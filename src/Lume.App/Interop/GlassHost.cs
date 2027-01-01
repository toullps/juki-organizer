using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;

namespace Lume.Desktop.Interop;

/// <summary>O acrílico fica sob a superfície do cartão. A janela transparente do
/// widget continua livre para desenhar sombra, rótulos e ícones fora do cartão.</summary>
internal sealed class GlassHost(DesktopWindow window, Func<Border> surface) : IDisposable
{
    private const int ImmersiveDark = 20, SystemBackdrop = 38, Acrylic = 3;
    private const int ToolWindow = 0x80, NoActivate = 0x08000000, Transparent = 0x20;
    private const uint Show = 0x40;
    private HwndSource? _source;
    private (int X, int Y, int W, int H, int Radius, bool FlatTop)? _last;
    private bool _enabled, _dark, _failed, _updating, _disposed;
    private Border? _tinted;

    [StructLayout(LayoutKind.Sequential)]
    private struct Margins { public int Left, Right, Top, Bottom; }
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(nint hwnd, int attribute, ref int value, int bytes);
    [DllImport("dwmapi.dll")] private static extern int DwmExtendFrameIntoClientArea(nint hwnd, ref Margins margins);
    [DllImport("gdi32.dll")] private static extern nint CreateRoundRectRgn(int left, int top, int right, int bottom, int width, int height);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(nint obj);
    [DllImport("user32.dll")] private static extern int SetWindowRgn(nint hwnd, nint region, bool redraw);

    internal static bool CanBlur => OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22621) &&
        !SystemParameters.HighContrast && !SystemParameters.IsRemoteSession;

    // O Arquivos usa a moldura da própria janela. Os widgets usam um HWND de apoio.
    internal static bool SetBackdrop(nint h, bool dark, bool enable)
    {
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22621)) return false;
        int mode = dark ? 1 : 0, effect = enable ? Acrylic : 1; // DWMSBT_NONE
        DwmSetWindowAttribute(h, ImmersiveDark, ref mode, sizeof(int));
        return DwmSetWindowAttribute(h, SystemBackdrop, ref effect, sizeof(int)) >= 0 && enable;
    }

    public void Configure(bool enable, bool dark)
    {
        _enabled = enable && CanBlur;
        if (!_enabled || dark != _dark) Release();
        if (!_enabled) _failed = false;
        _dark = dark;
        Update(true);
    }

    private static nint HitTest(nint hwnd, int msg, nint w, nint l, ref bool handled)
    {
        if (msg != 0x84) return 0;
        handled = true;
        return -1; // HTTRANSPARENT
    }

    private bool Create()
    {
        var parameters = new HwndSourceParameters("Lume · vidro", 1, 1)
        {
            WindowStyle = unchecked((int)0x80000000), // WS_POPUP, inicialmente oculta
            ExtendedWindowStyle = ToolWindow | NoActivate | Transparent,
            HwndSourceHook = HitTest
        };
        _source = new HwndSource(parameters);
        _source.CompositionTarget.BackgroundColor = Colors.Transparent;
        _source.RootVisual = new DrawingVisual();
        var margins = new Margins { Left = -1, Right = -1, Top = -1, Bottom = -1 };
        var h = _source.Handle;
        return DwmExtendFrameIntoClientArea(h, ref margins) >= 0 && SetBackdrop(h, _dark, true);
    }

    public void Update(bool reorder = false)
    {
        if (_disposed || _failed || !_enabled || _updating) return;
        _updating = true;
        try
        {
            var card = surface();
            if (window.Handle == 0 || !window.IsVisible || window.WindowState == WindowState.Minimized ||
                window.Editing || !card.IsVisible ||
                !card.IsArrangeValid || card.ActualWidth < 2 || card.ActualHeight < 2 ||
                PresentationSource.FromVisual(card) == null)
            {
                Hide();
                return;
            }

            // Durante o recorte da ilha ou a entrada/saída da dock, usar só o vidro
            // do WPF. Assim o retângulo nativo não aparece antes da animação.
            for (DependencyObject? node = card; node != null && node != window; node = VisualTreeHelper.GetParent(node))
                if (node is FrameworkElement element && Motion.IsMoving(element)) { Hide(); return; }

            var a = card.PointToScreen(new Point());
            var b = card.PointToScreen(new Point(card.ActualWidth, card.ActualHeight));
            int x = (int)Math.Ceiling(a.X), y = (int)Math.Ceiling(a.Y);
            int width = (int)Math.Floor(b.X) - x, height = (int)Math.Floor(b.Y) - y;
            if (width < 2 || height < 2) { Hide(); return; }
            var radius = (int)Math.Round(card.CornerRadius.BottomLeft * width / card.ActualWidth);
            var flat = card.CornerRadius.TopLeft == 0;
            var bounds = (x, y, width, height, radius, flat);
            if (!reorder && _last == bounds && _tinted == card) return;
            if (_source == null && !Create()) { Fail(); return; }
            var h = _source!.Handle;
            if (_last is not { } prior || prior.W != width || prior.H != height || prior.Radius != radius || prior.FlatTop != flat)
            {
                var rgn = CreateRoundRectRgn(0, flat ? -radius : 0, width + 1, height + 1, radius * 2, radius * 2);
                if (rgn == 0 || SetWindowRgn(h, rgn, true) == 0)
                {
                    if (rgn != 0) DeleteObject(rgn);
                    Fail();
                    return;
                }
                // Em caso de sucesso, o Windows é dono da região.
            }
            if (!Native.SetWindowPos(h, window.Handle, x, y, width, height, Native.SWP_NOACTIVATE | Show))
            {
                Fail();
                return;
            }
            _last = bounds;
            if (_tinted != card)
            {
                _tinted?.ClearValue(Border.BackgroundProperty);
                _tinted = card;
                card.SetResourceReference(Border.BackgroundProperty, "FrostBrush");
            }
        }
        catch (Exception ex) when (ex is Win32Exception or COMException or InvalidOperationException
            or ArgumentException or EntryPointNotFoundException or DllNotFoundException) { Fail(); }
        finally { _updating = false; }
    }

    private void Hide()
    {
        if (_last != null && _source != null && !_source.IsDisposed) Native.ShowWindow(_source.Handle, 0);
        _last = null;
        _tinted?.ClearValue(Border.BackgroundProperty);
        _tinted = null;
    }

    private void Release()
    {
        Hide();
        _source?.Dispose();
        _source = null;
    }

    private void Fail() { _failed = true; Release(); }
    public void Dispose() { _disposed = true; Release(); }
}
