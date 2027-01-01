using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shapes;
using Lume.Core;

namespace Lume.Desktop.Interop;

/// <summary>
/// Janela pequena sem moldura, fora do Alt+Tab. Por padrão fica atrás dos aplicativos.
/// Só a área desenhada recebe cliques; o resto continua sendo do Windows.
/// </summary>
public class DesktopWindow : Window
{
    public const double Pad = 14; // folga para a sombra

    private readonly Grid _root = new() { Margin = new Thickness(Pad) };
    private readonly ScaleTransform _scale = new(1, 1);
    private readonly Grid _edit;
    private readonly Rectangle _outline;
    private bool _raising;
    private GlassHost? _glass;

    internal void BindGlass(Func<Border> surface)
    {
        _glass = new GlassHost(this, surface);
        LayoutUpdated += (_, _) => _glass.Update();
        LocationChanged += (_, _) => _glass.Update();
        StateChanged += (_, _) => _glass.Update(true);
        IsVisibleChanged += (_, _) => _glass.Update(true);
        Closed += (_, _) => _glass.Dispose();
    }

    internal void ConfigureGlass(bool enabled, bool dark) => _glass?.Configure(enabled, dark);
    internal void RefreshGlass() => _glass?.Update();

    public string WidgetId { get; }
    public bool AlwaysOnTop { get; set; }
    public bool Editing { get; private set; }
    public IntPtr Handle { get; private set; }

    public DesktopWindow(string id)
    {
        WidgetId = id;
        Title = $"{Branding.AppName} — {id}";
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ResizeMode = ResizeMode.NoResize;
        ShowInTaskbar = false;
        ShowActivated = false;
        SizeToContent = SizeToContent.WidthAndHeight;
        SetResourceReference(FontFamilyProperty, "UiFont");
        TextOptions.SetTextFormattingMode(this, TextFormattingMode.Ideal);

        _outline = new Rectangle { StrokeThickness = 2, StrokeDashArray = [4, 3], RadiusX = 18, RadiusY = 18 };
        _outline.SetResourceReference(Shape.StrokeProperty, "AccentBrush");
        _edit = new Grid { Visibility = Visibility.Collapsed, Background = new SolidColorBrush(Color.FromArgb(40, 255, 193, 170)), Cursor = Cursors.SizeAll };
        _edit.Children.Add(_outline);
        _root.LayoutTransform = _scale;
    }

    public FrameworkElement? Body
    {
        set
        {
            _root.Children.Clear();
            if (value is not null) _root.Children.Add(value);
            _root.Children.Add(_edit);
            Content = _root;
        }
    }
    public UIElement EditSurface => _edit;
    public double Zoom { set { _scale.ScaleX = _scale.ScaleY = value; } }
    /// <summary>Tamanho visível em DIPs (sem a folga da sombra).</summary>
    public Size CardSize => new(Math.Max(0, ActualWidth - 2 * Pad), Math.Max(0, ActualHeight - 2 * Pad));

    private bool _leaving;
    public void Reveal()
    {
        var animate = !IsVisible || _leaving;
        _leaving = false;
        Show();
        if (animate) Motion.Appear(_root);
    }
    public void Dismiss()
    {
        if (!IsVisible || _leaving) return;
        _leaving = true;
        Motion.Vanish(_root, () => { _leaving = false; Hide(); });
    }
    /// <summary>Retorno visual enquanto a pessoa arrasta.</summary>
    public void Lift(bool on) => _root.Opacity = on ? 0.82 : 1;

    public void SetEditing(bool on, bool selected = false)
    {
        Editing = on;
        _edit.Visibility = on ? Visibility.Visible : Visibility.Collapsed;
        _outline.StrokeThickness = selected ? 3 : 1.5;
        ApplyZOrder();
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        Handle = new WindowInteropHelper(this).Handle;
        var ex = (long)Native.GetWindowLongPtr(Handle, Native.GWL_EXSTYLE) | Native.WS_EX_TOOLWINDOW;
        Native.SetWindowLongPtr(Handle, Native.GWL_EXSTYLE, new IntPtr(ex));
        HwndSource.FromHwnd(Handle)!.AddHook(Hook);
        ApplyZOrder();
    }

    private IntPtr Hook(IntPtr hwnd, int msg, IntPtr w, IntPtr l, ref bool handled)
    {
        if (msg == Native.WM_WINDOWPOSCHANGING && !AlwaysOnTop && !Editing && !_raising)
        {
            var pos = Marshal.PtrToStructure<Native.WINDOWPOS>(l);
            if ((pos.Flags & Native.SWP_NOZORDER) == 0)
            {
                if (Native.JustAboveDesktop(hwnd) is { } after) pos.InsertAfter = after;
                else pos.Flags |= Native.SWP_NOZORDER;
                Marshal.StructureToPtr(pos, l, false);
            }
        }
        return IntPtr.Zero;
    }

    private void Z(IntPtr after) =>
        Native.SetWindowPos(Handle, after, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);

    public void ApplyZOrder()
    {
        if (Handle == IntPtr.Zero) return;
        Topmost = AlwaysOnTop || Editing;
        if (!Topmost)
        {
            _raising = true;
            Z(Native.HWND_NOTOPMOST);
            _raising = false;
            Z(Native.HWND_BOTTOM); // o gancho acima troca por "logo acima da área de trabalho"
        }
        _glass?.Update(true);
    }

    /// <summary>Traz à frente quando a área de trabalho é mostrada (Win+D).</summary>
    public void RaiseOverDesktop()
    {
        if (Handle == IntPtr.Zero || AlwaysOnTop) return;
        _raising = true;
        Z(Native.HWND_TOPMOST);
        Z(Native.HWND_NOTOPMOST);
        _raising = false;
        _glass?.Update(true);
    }

    public void MoveToPixels(double x, double y) =>
        Native.SetWindowPos(Handle, IntPtr.Zero, (int)Math.Round(x), (int)Math.Round(y), 0, 0, Native.SWP_NOSIZE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE);
}
