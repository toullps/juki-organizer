using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using Lume.Desktop.Interop;

namespace Lume.Desktop.Views;

/// <summary>Miniaturas temporárias do compositor do Windows, sem salvar capturas.</summary>
internal sealed class WindowPicker : Window
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Properties
    {
        public uint Flags;
        public Native.RECT Destination, Source;
        public byte Opacity;
        public int Visible, ClientOnly;
    }

    [DllImport("dwmapi.dll")] private static extern int DwmRegisterThumbnail(nint dest, nint source, out nint thumbnail);
    [DllImport("dwmapi.dll")] private static extern int DwmQueryThumbnailSourceSize(nint thumbnail, out Native.SIZE size);
    [DllImport("dwmapi.dll")] private static extern int DwmUpdateThumbnailProperties(nint thumbnail, ref Properties properties);
    [DllImport("dwmapi.dll")] private static extern int DwmUnregisterThumbnail(nint thumbnail);

    private readonly List<nint> _live = [];
    private readonly List<(nint Hwnd, string Title)> _windows;
    private readonly UniformGrid _cards = new();
    private readonly StackPanel _footer = new() { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center };
    private readonly int _count;
    private int _page;
    private bool _closing;

    public WindowPicker(FrameworkElement anchor, List<(nint Hwnd, string Title)> windows, Action? another, bool hover = false)
    {
        _windows = windows;
        ShowActivated = !hover;
        Title = "Janelas do aplicativo";
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.NoResize;
        ShowInTaskbar = false;
        Topmost = true;
        SetResourceReference(BackgroundProperty, "SurfaceBrush");
        SetResourceReference(ForegroundProperty, "TextBrush");
        SetResourceReference(FontFamilyProperty, "UiFont");

        var point = anchor.PointToScreen(new Point(anchor.ActualWidth / 2, 0));
        var monitors = Native.Monitors();
        var display = monitors.FirstOrDefault(m => point.X >= m.Work.X && point.X < m.Work.Right &&
            point.Y >= m.Work.Y && point.Y < m.Work.Bottom) ?? monitors.FirstOrDefault();
        var scale = display?.Scale ?? 1;
        var area = display?.Work ?? new Lume.Core.Box(0, 0, SystemParameters.WorkArea.Width, SystemParameters.WorkArea.Height);
        _cards.Columns = Math.Min(windows.Count, Math.Clamp((int)((area.W / scale - 24) / 220), 1, 4));
        _cards.Rows = windows.Count > _cards.Columns && area.H / scale >= 490 ? 2 : 1;
        _count = _cards.Columns * _cards.Rows;
        Width = Math.Min(area.W / scale, 220 * _cards.Columns + 24);
        Height = Math.Min(area.H / scale, 156 * _cards.Rows + 66);
        var body = new DockPanel { Margin = new Thickness(10) };
        DockPanel.SetDock(_footer, Dock.Bottom);
        body.Children.Add(_footer);
        body.Children.Add(_cards);
        Content = body;

        void Command(string text, Action action)
        {
            var button = new Button { Content = text };
            button.Click += (_, _) => action();
            _footer.Children.Add(button);
        }
        if (windows.Count > _count)
        {
            var pages = (windows.Count + _count - 1) / _count;
            Command("←", () => ShowPage((_page + pages - 1) % pages));
            Command("→", () => ShowPage((_page + 1) % pages));
        }
        if (another != null) Command("Nova janela", () => { Close(); another(); });
        Command("Voltar à dock", Close);
        SourceInitialized += (_, _) =>
        {
            var x = Math.Clamp(point.X - Width * scale / 2, area.X, Math.Max(area.X, area.Right - Width * scale));
            var y = Math.Clamp(point.Y - (Height + 14) * scale, area.Y, Math.Max(area.Y, area.Bottom - Height * scale));
            Native.SetWindowPos(new WindowInteropHelper(this).Handle, 0, (int)x, (int)y, 0, 0,
                Native.SWP_NOSIZE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE);
        };
        Loaded += (_, _) => ShowPage(0);
        PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) Close(); };
        Closing += (_, _) => _closing = true;
        Deactivated += (_, _) => { if (!_closing && IsVisible) Close(); };
        Closed += (_, _) => ClearThumbnails();
    }

    private void ClearThumbnails()
    {
        foreach (var handle in _live) DwmUnregisterThumbnail(handle);
        _live.Clear();
    }

    private void ShowPage(int page)
    {
        _page = page;
        ClearThumbnails();
        _cards.Children.Clear();
        var previews = new List<(nint Source, Border Frame)>();
        foreach (var (hwnd, title) in _windows.Skip(page * _count).Take(_count))
        {
            var frame = new Border { Width = 184, Height = 105, CornerRadius = new CornerRadius(8) };
            frame.SetResourceReference(BackgroundProperty, "FieldBrush");
            var stack = new StackPanel();
            stack.Children.Add(frame);
            stack.Children.Add(new TextBlock { Text = (Native.IsIconic(hwnd) ? "↓ " : "") + title,
                TextTrimming = TextTrimming.CharacterEllipsis, Width = 154, Margin = new Thickness(0,6,30,0) });
            var button = new Button { Content = stack, ToolTip = title, Padding = new Thickness(4) };
            // O DWM não acompanha a transformação do botão.
            Motion.SetPress(button, false);
            System.Windows.Automation.AutomationProperties.SetName(button, title);
            button.Click += (_, _) => { Close(); Native.Activate(hwnd); };
            var card = new Grid();
            card.Children.Add(button);
            Native.GetWindowThreadProcessId(hwnd, out var pid);
            var close = new Button
            {
                Content = "×", FontSize = 18, Width = 28, Height = 26,
                HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom,
                Margin = new Thickness(0,0,5,4), Padding = new Thickness(0), ToolTip = "Fechar esta janela"
            };
            close.SetResourceReference(BackgroundProperty, "FieldBrush");
            System.Windows.Automation.AutomationProperties.SetName(close, "Fechar janela " + title);
            close.Click += (_, _) =>
            {
                Close();
                if (!Native.RequestClose(hwnd, pid))
                    MessageBox.Show("A janela já fechou ou o Windows não permitiu solicitar o fechamento.", "Lume");
            };
            card.Children.Add(close);
            _cards.Children.Add(card);
            previews.Add((hwnd, frame));
        }
        UpdateLayout();
        if ((ShowActivated || IsActive) && _cards.Children.Count > 0) ((Grid)_cards.Children[0]).Children[0].Focus();
        var dest = new WindowInteropHelper(this).Handle;
        var dpi = VisualTreeHelper.GetDpi(this).DpiScaleX;
        foreach (var (source, frame) in previews)
        {
            if (DwmRegisterThumbnail(dest, source, out var id) != 0) continue;
            _live.Add(id);
            if (DwmQueryThumbnailSourceSize(id, out var size) != 0 || size.Cx <= 0 || size.Cy <= 0) continue;
            var pos = frame.TranslatePoint(new Point(), this);
            var ratio = Math.Min(frame.ActualWidth / size.Cx, frame.ActualHeight / size.Cy);
            var x = (pos.X + (frame.ActualWidth - size.Cx * ratio) / 2) * dpi;
            var y = (pos.Y + (frame.ActualHeight - size.Cy * ratio) / 2) * dpi;
            var props = new Properties { Flags = 1 | 8, Visible = 1,
                Destination = new Native.RECT { Left = (int)x, Top = (int)y,
                    Right = (int)(x + size.Cx * ratio * dpi), Bottom = (int)(y + size.Cy * ratio * dpi) } };
            DwmUpdateThumbnailProperties(id, ref props);
        }
    }
}
