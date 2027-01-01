using System.Diagnostics;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;
using Lume.Desktop.Views;

namespace Lume.Desktop.Widgets;

/// <summary>
/// Dock: Iniciar, apps fixados e abertos, lixeira, volume e relógio. Os ícones crescem em onda
/// seguindo o ponteiro; o nome aparece acima. Pode ficar na área de trabalho, sobre os apps ou recolher.
/// </summary>
public sealed partial class DockView : Grid
{
    private const double Max = 1.4, Lift = 5;
    private readonly TextBlock _clock = new() { FontSize = 12, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center };
    private readonly List<(int Index, TranslateTransform Shift)> _dividers = [];
    private bool _onDesktop;
    private Slot? _hovered;

    private sealed class Slot
    {
        public required Button Button;
        public required string Name;
        public double Width;
        public Spring Wave = new(1);
        public readonly ScaleTransform Scale = new(1, 1);
        public readonly TranslateTransform Shift = new();
        public Ellipse? Dot;
        public bool Utility;
        public Func<Window?>? OwnWindow;
        public DockEntry? Entry;
        public string? Path; // app aberto, não fixado
    }

    private readonly Shell _shell;
    internal Border Surface => _card;
    private readonly Border _card = new() { VerticalAlignment = VerticalAlignment.Bottom };
    private readonly StackPanel _row = new() { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Bottom, HorizontalAlignment = HorizontalAlignment.Center };
    private readonly Grid _body = new();
    private readonly Border _handle = new() { Width = 180, Height = 16, VerticalAlignment = VerticalAlignment.Bottom, HorizontalAlignment = HorizontalAlignment.Center, Visibility = Visibility.Collapsed };
    private readonly Canvas _labels = new() { IsHitTestVisible = false };
    private readonly Border _label = new() { CornerRadius = new CornerRadius(8), Padding = new Thickness(10, 3, 10, 4), Opacity = 0 };
    private readonly TextBlock _labelText = new() { FontSize = 12 };

    private DockFlyout? _flyout;
    private MenuItem? _clockItem;
    private readonly List<Slot> _slots = [];
    private readonly DispatcherTimer _running = new() { Interval = TimeSpan.FromSeconds(2) };
    private readonly DispatcherTimer _hide = new() { Interval = TimeSpan.FromMilliseconds(420) };
    private static readonly Dictionary<string, ImageSource?> Icons = [];
    private List<(IntPtr Hwnd, string Title, string Path)> _windows = [];
    private string _signature = "";
    private double? _pointer;
    private double _spare, _barHeight, _icon;
    private bool _animating, _collapsed;
    private TimeSpan _frame;
    private Point _press;

    public DockView(Shell shell)
    {
        _shell = shell;
        _previewDelay.Tick += (_, _) => OpenHoverPreview();
        _previewLeave.Tick += (_, _) =>
        {
            if (_preview is not { IsMouseOver: true } && _previewSlot?.Button.IsMouseOver != true) StopPreview();
            else _previewLeave.Stop();
        };
        PreviewMouseDown += (_, e) =>
        {
            StopPreview();
            if (_flyout == null) return;
            var same = _flyout.Anchor.IsMouseOver && e.ChangedButton == MouseButton.Left;
            _flyout.Close();
            if (same) e.Handled = true;
        };
        PreviewKeyDown += (_, _) => StopPreview();
        _card.SetResourceReference(Border.StyleProperty, "Card");
        _card.Padding = new Thickness(0);
        _body.Children.Add(_card);
        _body.Children.Add(_row);
        _label.SetResourceReference(Border.BackgroundProperty, "GlassBrush");
        _label.SetResourceReference(Border.BorderBrushProperty, "RimBrush");
        _label.BorderThickness = new Thickness(1);
        _labelText.FontSize = 12;
        _labelText.FontWeight = FontWeights.SemiBold;
        _label.IsHitTestVisible = false;
        _clock.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
        _clock.Typography.NumeralAlignment = FontNumeralAlignment.Tabular;
        _labelText.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
        _label.Child = _labelText;
        _labels.Children.Add(_label);
        _handle.Background = Brushes.Transparent;
        var bar = new Border { Height = 6, CornerRadius = new CornerRadius(3), VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(20, 0, 20, 2) };
        bar.SetResourceReference(Border.BackgroundProperty, "PanelBrush");
        _handle.Child = bar;
        Children.Add(_body);
        Children.Add(_handle);
        Children.Add(_labels);



        var own = new ContextMenu();
        var toggle = new MenuItem();
        toggle.Click += (_, _) => { _shell.Settings.HideTaskbar = !_shell.Settings.HideTaskbar; _shell.Apply(); };
        own.Items.Add(toggle);
        own.Opened += (_, _) => toggle.Header = _shell.Settings.HideTaskbar ? "Mostrar a barra do Windows" : "Esconder a barra do Windows";
        AddWindowsCommands(own);
        _card.ContextMenu = own;

        AllowDrop = true;
        Drop += OnDrop;
        MouseMove += (_, e) => Point_(e.GetPosition(_row).X);
        MouseEnter += (_, _) => { _hide.Stop(); if (_collapsed) Show_(); };
        MouseLeave += (_, _) => { Point_(null); if (ShouldRetract) _hide.Start(); };
        KeyboardNavigation.SetDirectionalNavigation(_row, KeyboardNavigationMode.Cycle);
        _running.Tick += (_, _) => Refresh(false);
        _hide.Tick += (_, _) =>
        {
            if (!ShouldRetract) { _hide.Stop(); return; }
            if (_flyout != null || _preview != null || own.IsOpen || IsMouseOver || (IsKeyboardFocusWithin && InputManager.Current.MostRecentInputDevice is KeyboardDevice) || Mouse.Captured is not null || _slots.Any(s => s.Button.ContextMenu?.IsOpen == true)) return;
            _hide.Stop();
            Hide_();
        };
        IsVisibleChanged += (_, _) =>
        {
            if (IsVisible) _running.Start();
            else
            {
                _flyout?.Close();
                StopPreview();
                _running.Stop();
                _hide.Stop();
                _animating = false;
                CompositionTarget.Rendering -= Step;
                _hovered = null;
                _label.Opacity = 0;
                foreach (var slot in _slots) slot.Wave = new Spring(1);
                Apply_();
            }
        };
        Rebuild();
    }

    public void SetClock(DateTime now)
    {
        _clock.Text = now.ToString(_shell.Settings.Use24Hours ? "HH:mm" : "h:mm tt", Dates.PtBr);
        _date.Text = now.ToString("dd/MM/yyyy", Dates.PtBr);
        if (_clockItem != null) _clockItem.Header = _clock.Text + "   Notificações do Windows";
    }

    // ---------- conteúdo ----------
    public bool AutoCollapse => _shell.Settings.DockMode == "recolher" ||
        (_shell.Settings.HideTaskbar && _shell.Settings.DockMode == "atras");

    private bool ShouldRetract => AutoCollapse && !_shell.Editing &&
        (!_onDesktop || _shell.Settings.DockMode == "recolher");

    public void DesktopChanged(bool desktop)
    {
        if (_shell.Editing) { _hide.Stop(); Show_(); return; }
        if (_onDesktop == desktop && (!ShouldRetract || _collapsed || _hide.IsEnabled || IsMouseOver)) return;
        _onDesktop = desktop;
        if (!ShouldRetract) { _hide.Stop(); Show_(); }
        else if (IsVisible && !IsMouseOver) _hide.Start();
    }

    public void Rebuild() => Refresh(true);

    private void Refresh(bool force)
    {
        if (_flyout != null)
        {
            if (!force) { UpdateStatus(); return; }
            _flyout.Close();
        }
        var s = _shell.Settings;
        _windows = Native.AppWindows();
        var pinned = s.DockItems.Select(e => DockService.CachedExecutable(e.Target)).OfType<string>().ToHashSet(StringComparer.OrdinalIgnoreCase);
        var open = s.DockRunning
            ? _windows.GroupBy(w => w.Path, StringComparer.OrdinalIgnoreCase)
                .Where(g => !pinned.Contains(g.Key)).Select(g => g.Key)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase).ToList()
            : [];
        var minimized = s.DockRunning ? _windows.Where(w => Native.IsIconic(w.Hwnd)).OrderBy(w => w.Hwnd.ToInt64()).Take(3).ToList() : [];
        var signature = string.Join("|", open) + ";" + string.Join(",", minimized.Select(w => w.Hwnd));
        if (force || signature != _signature) { _signature = signature; Build(open, minimized); }
        UpdateIndicators();
        UpdateStatus();
    }

    private void Build(List<string> open, List<(IntPtr Hwnd, string Title, string Path)> minimized)
    {
        var s = _shell.Settings;
        StopPreview();
        _icon = s.DockSize switch { 0 => 31, 2 => 50, _ => 39 };
        _hovered = null;
        _label.Opacity = 0;
        _dividers.Clear();
        _row.Children.Clear();
        _slots.Clear();

        var monitors = Native.Monitors();
        var monitor = monitors.Count == 0 ? null : LayoutMath.Pick(s.Widget(AppSettings.Dock), monitors);
        var available = monitor == null ? SystemParameters.WorkArea.Width : monitor.Work.W / monitor.Scale;
        var width = available / s.TextScale;
        if (width < 600) _icon = Math.Min(_icon, 31);
        if (width < 480) _icon = 23;
        var slotWidth = _icon + 10;
        _spare = Math.Ceiling(slotWidth * (Max - 1) * 2);
        _barHeight = _icon + 18;
        _card.CornerRadius = new CornerRadius(_barHeight * 0.32);
        var layout = DockLayout.Fit(width, _icon, s.DockSystem, s.DockItems.Count + open.Count, minimized.Count);
        var room = layout.Capacity;
        var minimizedCount = layout.Minimized;

        var start = PanelSlot("Iniciar", "", 0, DockPage.Start);
        start.Button.ContextMenu = new ContextMenu();
        AddWindowsCommands(start.Button.ContextMenu);
        Add(start);
        if (layout.Expanded)
        {
            Add(PanelSlot("Pesquisar", "\uE721", 34, DockPage.Search));
            Add(PanelSlot("Janelas abertas", "\uE7C4", 34, DockPage.Windows));
        }
        Add(LocalWindow("Arquivos do Lume", "\uE8B7", () => _shell.FilesWindow, () => _shell.OpenFiles()));
        Add(LocalWindow(Branding.AppName, "\uE71D", () => _shell.SettingsWindow, () => _shell.OpenPanel()));
        if (open.Count != 0 || s.DockItems.Count != 0) Separator();

        foreach (var entry in s.DockItems.Take(room)) Add(Pinned(entry));
        if (open.Count > 0 && s.DockItems.Count > 0 && room > s.DockItems.Count) Separator();
        foreach (var path in open.Take(Math.Max(0, room - s.DockItems.Count))) Add(Running(path));

        var hidden = s.DockItems.Skip(room).Select(e => (e.Name, (Action)(() => Open(e))))
            .Concat(open.Skip(Math.Max(0, room - s.DockItems.Count)).Select(p => (System.IO.Path.GetFileNameWithoutExtension(p), (Action)(() => ActivateFirst(p))))).ToList();
        if (hidden.Count > 0)
        {
            Slot? more = null;
            more = Fixed("Mais apps", Glyph("\uE712"), () => ShowMenu(more!.Button, hidden));
            Add(more);
        }

        Separator();
        foreach (var window in minimized.Take(minimizedCount))
        {
            var miniature = new Grid { Width = _icon - 4, Height = _icon * 0.72 };
            var outline = new Border { CornerRadius = new CornerRadius(5), BorderThickness = new Thickness(1,5,1,1) };
            outline.SetResourceReference(Border.BorderBrushProperty, "AccentBrush");
            outline.SetResourceReference(Border.BackgroundProperty, "SurfaceBrush");
            miniature.Children.Add(outline);
            if (IconFor(window.Path) is { } img)
                miniature.Children.Add(new Image { Source = img, Width = _icon * 0.51, Height = _icon * 0.51,
                    HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom });
            Native.GetWindowThreadProcessId(window.Hwnd, out var pid);
            var slot = Fixed("Minimizada · " + window.Title, miniature, () =>
            {
                Native.GetWindowThreadProcessId(window.Hwnd, out var current);
                if (pid == current && current != 0) Native.Activate(window.Hwnd);
            });
            var menu = new ContextMenu();
            Item(menu, "Fechar janela", () => CloseWindow(window.Hwnd, pid));
            slot.Button.ContextMenu = menu;
            Add(slot);
        }
        Add(Fixed("Lixeira", Glyph("\uE74D"), () => Start("explorer.exe", "shell:RecycleBinFolder")));
        Separator();
        AddSystemControls(layout);

        // folga para os ícones crescerem para os lados e para cima sem mudar o tamanho da janela
        // Uma zona de ativação na borda física, sem a alça preta sobre outros apps.
        var edge = AutoCollapse && s.HideTaskbar;
        _handle.Background = edge ? new SolidColorBrush(Color.FromArgb(1, 0, 0, 0)) : Brushes.Transparent;
        // A zona de ativação permanece junto à borda mesmo com a dock flutuando.
        _body.Margin = edge ? new Thickness(0, 0, 0, 5) : new Thickness(0);
        _handle.Height = edge ? 3 : 16;
        _handle.Child.Visibility = edge ? Visibility.Collapsed : Visibility.Visible;
        _handle.Width = edge ? Math.Min(available / s.TextScale, Math.Max(180, _slots.Count * slotWidth)) : 180;
        _row.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        Width = Math.Ceiling(_row.DesiredSize.Width) + 2 * (_spare + 10);
        Height = _barHeight + _icon * (Max - 1) + 34 + _body.Margin.Bottom;
        _card.Height = _barHeight;
        _card.Margin = new Thickness(_spare, 0, _spare, 0);
        if (!ShouldRetract || IsMouseOver) { _hide.Stop(); Show_(); } else Hide_();
    }

    private Slot PanelSlot(string name, string glyph, double width, DockPage page, bool clock = false, bool indicator = false)
    {
        Slot? slot = null;
        void ShowPanel()
        {
            if (slot == null || !slot.Button.IsVisible || _shell.Editing) return;
            var previous = _flyout;
            previous?.Close();
            if (previous?.Anchor == slot.Button) return;
            StopPreview();
            Point_(null);
            var panel = _flyout = new DockFlyout(_shell, slot.Button, page, Open, StatusLines);
            panel.Closed += (_, _) =>
            {
                if (_flyout != panel) return;
                _flyout = null;
                if (ShouldRetract && !IsMouseOver && IsVisible) _hide.Start();
            };
            panel.Show();
        }
        slot = page == DockPage.Start ? Fixed(name, StartIcon(), ShowPanel)
            : indicator ? Indicator(width, name, ShowPanel) : Utility(name, glyph, width, ShowPanel, clock);
        return slot;
    }

    private Slot Utility(string name, string glyph, double width, Action action, bool clock = false)
    {
        var content = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
        var symbol = Glyph(glyph);
        symbol.Width = 19;
        symbol.FontSize = clock ? 10 : 14;
        if (clock)
        {
            content.Orientation = Orientation.Vertical;
            if (_clock.Parent is Panel old) old.Children.Remove(_clock);
            if (_date.Parent is Panel dates) dates.Children.Remove(_date);
            _clock.HorizontalAlignment = HorizontalAlignment.Center;
            _date.SetResourceReference(TextBlock.ForegroundProperty, "Text2Brush");
            content.Children.Add(_clock);
            content.Children.Add(_date);
        }
        else content.Children.Add(symbol);
        var button = new Button { Content = content, Width = width, Height = 32, Padding = new Thickness(0) };
        var slot = new Slot { Name = name, Button = button, Width = width, Utility = true };
        button.RenderTransform = slot.Shift;
        AutomationProperties.SetName(button, name);
        button.Click += (_, _) => action();
        return slot;
    }

    private void Separator()
    {
        var line = new Border { Width = 1, Height = _icon * 0.7, Margin = new Thickness(5, 0, 5, (_barHeight - _icon * 0.7) / 2), VerticalAlignment = VerticalAlignment.Bottom };
        var shift = new TranslateTransform();
        _dividers.Add((_slots.Count, shift));
        line.RenderTransform = shift;
        line.SetResourceReference(Border.BackgroundProperty, "RimBrush");
        _row.Children.Add(line);
    }

    /// <summary>Quatro quadrados arredondados.</summary>
    private UIElement StartIcon()
    {
        var grid = new UniformGrid { Rows = 2, Columns = 2, Width = _icon * 0.54, Height = _icon * 0.54, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        for (var i = 0; i < 4; i++)
        {
            var square = new Border { CornerRadius = new CornerRadius(2), Margin = new Thickness(1.5) };
            square.SetResourceReference(Border.BackgroundProperty, "TextBrush");
            grid.Children.Add(square);
        }
        return grid;
    }

    private TextBlock Glyph(string g)
    {
        var t = new TextBlock { Text = g, FontSize = _icon * 0.55, Width = _icon - 2, TextAlignment = TextAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        t.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
        t.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
        return t;
    }

    private static ImageSource? IconFor(string path)
    {
        if (!Icons.TryGetValue(path, out var img)) Icons[path] = img = DockService.IsLink(path) ? null : Native.ShellImage(path);
        return img;
    }

    private UIElement Picture(string target, string fallback) =>
        IconFor(target) is { } img ? new Image { Source = img, Width = _icon, Height = _icon } : Glyph(fallback);

    private Slot Make(string name, UIElement icon, Action click)
    {
        var dot = new Ellipse { Width = 4, Height = 4, Margin = new Thickness(0, 2, 0, 2), Visibility = Visibility.Hidden };
        dot.SetResourceReference(Shape.FillProperty, "AccentBrush");
        var stack = new StackPanel { Margin = new Thickness(0, 8, 0, 0) };
        var tile = new Border
        {
            Width = _icon, Height = _icon, CornerRadius = new CornerRadius(_icon * 0.26),
            Child = icon, BorderThickness = new Thickness(1)
        };
        tile.SetResourceReference(Border.BackgroundProperty, "FieldBrush");
        tile.SetResourceReference(Border.BorderBrushProperty, "OutlineBrush");
        if (icon is Image image)
        {
            image.Width = image.Height = _icon;
            tile.BorderThickness = new Thickness(0);
            tile.Background = Brushes.Transparent;
            RenderOptions.SetBitmapScalingMode(image, BitmapScalingMode.HighQuality);
            image.Clip = new RectangleGeometry(new Rect(0, 0, image.Width, image.Height), _icon * 0.22, _icon * 0.22);
        }
        else if (icon is TextBlock glyph && !SystemParameters.HighContrast)
        {
            var (top, bottom) = glyph.Text switch
            {
                "\uE8B7" => ("#64CBFF", "#1763D7"),
                "\uE71D" => ("#EF9FAF", "#AD467B"),
                "\uE74D" => ("#90A1AF", "#526375"),
                "\uE9E9" => ("#798698", "#344055"),
                _ => ("#A99CEF", "#6352B9")
            };
            tile.Background = new LinearGradientBrush((Color)ColorConverter.ConvertFromString(top),
                (Color)ColorConverter.ConvertFromString(bottom), 90);
            tile.BorderThickness = new Thickness(0);
            glyph.Foreground = Brushes.White;
        }
        else if (icon is Grid && name != "Iniciar")
        {
            tile.BorderThickness = new Thickness(0);
            tile.Background = Brushes.Transparent;
        }
        stack.Children.Add(tile);
        stack.Children.Add(dot);
        var button = new Button
        {
            Width = _icon + 8, Height = _barHeight, Padding = new Thickness(0), Margin = new Thickness(1, 0, 1, 0),
            Content = stack, VerticalContentAlignment = VerticalAlignment.Center,
        };
        var slot = new Slot { Button = button, Name = name, Width = _icon + 10, Dot = dot };
        stack.RenderTransform = new TransformGroup { Children = { slot.Scale, slot.Shift } };
        stack.RenderTransformOrigin = new Point(0.5, 1);
        AutomationProperties.SetName(button, name);
        button.Click += (_, _) => click();
        button.GotKeyboardFocus += (_, _) => { if (InputManager.Current.MostRecentInputDevice is KeyboardDevice) Point_(Center(slot)); };
        button.LostKeyboardFocus += (_, _) => { if (!IsMouseOver) Point_(null); };
        return slot;
    }

    private Slot Fixed(string name, UIElement icon, Action click) => Make(name, icon, click);

    private Slot LocalWindow(string name, string symbol, Func<Window?> current, Action open)
    {
        var slot = Fixed(name, Glyph(symbol), () =>
        {
            var window = current();
            if (window is { IsVisible: true } && window.WindowState != WindowState.Minimized &&
                new System.Windows.Interop.WindowInteropHelper(window).Handle == _lastApp)
                window.WindowState = WindowState.Minimized;
            else open();
        });
        slot.OwnWindow = current;
        var menu = new ContextMenu();
        Item(menu, "Abrir", open);
        Item(menu, "Fechar janela", () => current()?.Close());
        menu.Opened += (_, _) => ((MenuItem)menu.Items[1]).IsEnabled = current()?.IsVisible == true;
        slot.Button.ContextMenu = menu;
        return slot;
    }

    private Slot Pinned(DockEntry entry)
    {
        var exists = DockService.Exists(entry);
        var icon = exists ? Picture(entry.Target, DockService.IsLink(entry.Target) ? "\uE774" : "\uE7C3") : Glyph("\uE783");
        var slot = Make(exists ? entry.Name : entry.Name + " (não encontrado)", icon, () => Open(entry));
        slot.Entry = entry;
        var menu = new ContextMenu();
        if (exists && System.IO.Directory.Exists(entry.Target))
            Item(menu, "Abrir no Lume", () => _shell.OpenFiles(entry.Target));
        if (DockService.CachedExecutable(entry.Target) != null) AddWindowPicker(menu, slot);
        Item(menu, "Abrir nova janela", () => Launch(entry));
        Item(menu, "Mover para a esquerda", () => _shell.MoveDock(entry, -1));
        Item(menu, "Mover para a direita", () => _shell.MoveDock(entry, 1));
        Item(menu, "Renomear…", () => _shell.RenameDock(entry));
        if (!exists) Item(menu, "Localizar novamente…", () => _shell.RelocateDock(entry));
        Item(menu, exists ? "Desafixar" : "Remover atalho", () => _shell.RemoveDock(entry));
        slot.Button.ContextMenu = menu;

        // arrastar para reordenar
        slot.Button.PreviewMouseLeftButtonDown += (_, e) => _press = e.GetPosition(this);
        slot.Button.PreviewMouseMove += (_, e) =>
        {
            if (e.LeftButton != MouseButtonState.Pressed || Math.Abs(e.GetPosition(this).X - _press.X) < 8) return;
            slot.Button.Opacity = 0.4;
            DragDrop.DoDragDrop(slot.Button, new DataObject("lume.dock", entry.Id), DragDropEffects.Move);
            slot.Button.Opacity = 1;
        };
        return slot;
    }

    private Slot Running(string path)
    {
        var name = System.IO.Path.GetFileNameWithoutExtension(path);
        try
        {
            if (FileVersionInfo.GetVersionInfo(path).FileDescription is { Length: > 0 } description) name = description;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception) { }
        var slot = Make(name, Picture(path, "\uE7C4"), () =>
        {
            if (Keyboard.Modifiers == ModifierKeys.Shift) Launch(new DockEntry { Target = path });
            else ActivateFirst(path);
        });
        slot.Path = path;
        var menu = new ContextMenu();
        AddWindowPicker(menu, slot);
        Item(menu, "Abrir nova janela", () => Launch(new DockEntry { Target = path }));
        Item(menu, "Fixar no dock", () => _shell.AddDock(path));
        slot.Button.ContextMenu = menu;
        return slot;
    }

    private readonly DispatcherTimer _previewDelay = new() { Interval = TimeSpan.FromMilliseconds(540) };
    private readonly DispatcherTimer _previewLeave = new() { Interval = TimeSpan.FromMilliseconds(320) };
    private Slot? _previewSlot;
    private WindowPicker? _preview;

    private void StopPreview()
    {
        _previewDelay.Stop();
        _previewLeave.Stop();
        _previewSlot = null;
        var preview = _preview;
        _preview = null;
        if (preview?.IsVisible == true) preview.Close();
    }

    private void OpenHoverPreview()
    {
        _previewDelay.Stop();
        if (_flyout != null || _previewSlot is not { } slot || !slot.Button.IsMouseOver || !IsVisible || _collapsed ||
            _shell.Editing || Mouse.Captured != null || slot.Button.ContextMenu?.IsOpen == true) return;
        _windows = Native.AppWindows();
        var windows = WindowsFor(slot);
        if (windows.Count == 0) return;
        var preview = _preview = new WindowPicker(slot.Button, windows, null, hover: true);
        preview.MouseEnter += (_, _) => _previewLeave.Stop();
        preview.MouseLeave += (_, _) => _previewLeave.Start();
        preview.Closed += (_, _) => { if (_preview == preview) { _preview = null; StopPreview(); } };
        preview.Show();
    }

    private void Add(Slot slot)
    {
        if (slot.Path != null || slot.Entry != null)
        {
            slot.Button.MouseEnter += (_, _) =>
            {
                if (_previewSlot == slot && _preview != null) { _previewLeave.Stop(); return; }
                StopPreview();
                _previewSlot = slot;
                _previewDelay.Start();
            };
            slot.Button.MouseLeave += (_, _) =>
            {
                if (_previewSlot != slot) return;
                _previewDelay.Stop();
                _previewLeave.Start();
            };
        }
        _slots.Add(slot);
        _row.Children.Add(slot.Button);
    }

    private static void Item(ContextMenu menu, string header, Action run)
    {
        var m = new MenuItem { Header = header };
        m.Click += (_, _) => run();
        menu.Items.Add(m);
    }

    private static void ShowMenu(FrameworkElement anchor, IEnumerable<(string, Action)> items)
    {
        var menu = new ContextMenu { PlacementTarget = anchor, Placement = PlacementMode.Top };
        foreach (var (title, run) in items) Item(menu, title.Length > 60 ? title[..60] + "…" : title, run);
        menu.IsOpen = true;
    }

    // ---------- abrir ----------
    private List<(IntPtr Hwnd, string Title)> WindowsFor(Slot slot)
    {
        if (slot.OwnWindow?.Invoke() is { IsVisible: true } own)
            return [(new System.Windows.Interop.WindowInteropHelper(own).Handle, own.Title)];
        var exe = slot.Path ?? (slot.Entry is { } e ? DockService.CachedExecutable(e.Target) : null);
        if (exe is null) return [];
        return _windows.Where(w => w.Path.Equals(exe, StringComparison.OrdinalIgnoreCase))
            .Select(w => (w.Hwnd, w.Title)).ToList();
    }

    private static void CloseWindow(IntPtr hwnd, uint pid)
    {
        if (!Native.RequestClose(hwnd, pid))
            MessageBox.Show("A janela já fechou ou o Windows não permitiu solicitar o fechamento.", "Lume");
    }

    private void AddWindowPicker(ContextMenu menu, Slot slot)
    {
        var show = new MenuItem { Header = "Mostrar todas as janelas" };
        var close = new MenuItem { Header = "Fechar janela" };
        close.Click += (sender, e) =>
        {
            if (e.OriginalSource == close && close.Tag is Action request) request();
        };
        menu.Opened += (_, _) =>
        {
            _windows = Native.AppWindows();
            var windows = WindowsFor(slot);
            show.IsEnabled = windows.Count > 0;
            close.Visibility = windows.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
            close.Items.Clear();
            close.Tag = null;
            close.Header = windows.Count > 1 ? "Fechar janela…" : "Fechar janela";
            foreach (var (hwnd, title) in windows)
            {
                Native.GetWindowThreadProcessId(hwnd, out var pid);
                Action request = () => CloseWindow(hwnd, pid);
                if (windows.Count == 1) close.Tag = request;
                else
                {
                    var item = new MenuItem { Header = new TextBlock { Text = title, MaxWidth = 420,
                        TextTrimming = TextTrimming.CharacterEllipsis }, ToolTip = title };
                    item.Click += (_, _) => request();
                    close.Items.Add(item);
                }
            }
        };
        show.Click += (_, _) =>
        {
            menu.IsOpen = false;
            Dispatcher.BeginInvoke(new Action(() =>
            {
                _windows = Native.AppWindows();
                var windows = WindowsFor(slot);
                if (slot.Button.IsVisible && windows.Count > 0)
                    new WindowPicker(slot.Button, windows, null).Show();
            }));
        };
        menu.Items.Add(show);
        menu.Items.Add(close);
    }

    private void Choose(Button anchor, List<(IntPtr Hwnd, string Title)> windows, Action? another)
    {
        if (windows.Count == 1)
        {
            var hwnd = windows[0].Hwnd;
            if (hwnd == _lastApp && !Native.IsIconic(hwnd)) Native.Minimize(hwnd);
            else Native.Activate(hwnd);
            return;
        }
        if (Keyboard.Modifiers == ModifierKeys.Control)
        {
            var ordered = windows.OrderBy(w => w.Hwnd.ToInt64()).ToList();
            var current = ordered.FindIndex(w => w.Hwnd == _lastApp);
            Native.Activate(ordered[(current + 1) % ordered.Count].Hwnd);
            return;
        }
        new WindowPicker(anchor, windows, another).Show();
    }

    private void ActivateFirst(string path)
    {
        _windows = Native.AppWindows();
        var slot = _slots.FirstOrDefault(x => x.Path == path);
        var windows = _windows.Where(w => w.Path.Equals(path, StringComparison.OrdinalIgnoreCase)).Select(w => (w.Hwnd, w.Title)).ToList();
        if (windows.Count > 0) Choose(slot?.Button ?? _slots[0].Button, windows, null);
    }

    private void Open(DockEntry entry)
    {
        var anchor = _slots.FirstOrDefault(x => x.Entry == entry)?.Button ?? _slots[0].Button;
        if (!DockService.Exists(entry))
        {
            ShowMenu(anchor, [("Localizar novamente…", () => _shell.RelocateDock(entry)), ("Remover atalho", () => _shell.RemoveDock(entry))]);
            return;
        }
        _windows = Native.AppWindows();
        var windows = WindowsFor(new Slot { Button = anchor, Name = entry.Name, Entry = entry });
        if (windows.Count == 0 || Keyboard.Modifiers == ModifierKeys.Shift) Launch(entry);
        else Choose(anchor, windows, () => Launch(entry));
    }

    private void Launch(DockEntry entry)
    {
        if (!DockService.Launch(entry))
            ShowMenu(_slots[0].Button, [("Não consegui abrir. Localizar novamente…", () => _shell.RelocateDock(entry))]);
    }

    private static void Start(string file, string arguments)
    {
        try { Process.Start(new ProcessStartInfo(file, arguments) { UseShellExecute = true })?.Dispose(); }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or InvalidOperationException or IOException)
        { MessageBox.Show("O Windows não conseguiu abrir este recurso.", "Lume"); }
    }

    private void OnDrop(object sender, DragEventArgs e)
    {
        if (e.Data.GetData("lume.dock") is string id)
        {
            var list = _shell.Settings.DockItems;
            var item = list.FirstOrDefault(x => x.Id == id);
            if (item is null) return;
            var x = e.GetPosition(_row).X;
            var others = _slots.Where(s => s.Entry is not null && s.Entry != item).ToList();
            var at = others.Count(s => Center(s) < x);
            list.Remove(item);
            list.Insert(Math.Min(at, list.Count), item);
            _shell.Apply();
        }
        else if (e.Data.GetData(DataFormats.FileDrop) is string[] files)
            foreach (var f in files) _shell.AddDock(f);
    }

    // ---------- onda ----------
    private double Center(Slot slot) => slot.Button.TranslatePoint(new Point(slot.Button.Width / 2, 0), _row).X
        - (slot.Utility ? slot.Shift.X : 0);

    private void Point_(double? x)
    {
        if (x is not null) _pointer = x;
        var magnify = x is not null && _shell.Settings.DockMagnify && !Motion.Reduced;
        Slot? nearest = null;
        foreach (var slot in _slots)
        {
            var d = x is { } p ? Center(slot) - p : double.MaxValue;
            slot.Wave.Target = magnify && !slot.Utility ? DockWave.Scale(d, _icon * 2.6, Max) : 1;
            if (Math.Abs(d) <= slot.Width / 2) nearest = slot;
        }
        _hovered = nearest;
        ShowLabel(nearest);
        if (Motion.Reduced) { foreach (var slot in _slots) slot.Wave = new Spring(slot.Wave.Target); Apply_(); }
        else if (!_animating) { _animating = true; _frame = TimeSpan.Zero; CompositionTarget.Rendering += Step; }
    }

    private void Step(object? sender, EventArgs e)
    {
        if (Motion.Reduced)
        {
            _animating = false;
            CompositionTarget.Rendering -= Step;
            Point_(null);
            return;
        }
        var now = ((RenderingEventArgs)e).RenderingTime;
        var dt = _frame == TimeSpan.Zero ? 1.0 / 60 : Math.Clamp((now - _frame).TotalSeconds, 0, 0.05);
        _frame = now;
        var moving = false;
        foreach (var slot in _slots)
            if (!slot.Wave.Step(dt, Motion.Bouncy)) moving = true;
        Apply_();
        if (!moving) { _animating = false; CompositionTarget.Rendering -= Step; }
    }

    private void Apply_()
    {
        if (_slots.Count == 0) return;
        var widths = _slots.Select(s => s.Width).ToArray();
        var scales = _slots.Select(s => s.Wave.Value).ToArray();
        // separadores ficam fora da conta: o ponteiro é traduzido para a fila só de ícones
        double pointer = 0, packed = 0;
        foreach (var slot in _slots)
        {
            var left = Center(slot) - slot.Width / 2;
            if ((_pointer ?? 0) >= left) pointer = packed + Math.Min((_pointer ?? 0) - left, slot.Width);
            packed += slot.Width;
        }
        var offsets = DockWave.Offsets(widths, scales, pointer);
        for (var i = 0; i < _slots.Count; i++)
        {
            _slots[i].Scale.ScaleX = _slots[i].Scale.ScaleY = scales[i];
            _slots[i].Shift.X = offsets[i];
            _slots[i].Shift.Y = -Lift * Math.Max(0, scales[i] - 1) / (Max - 1); // o ícone sob o ponteiro sobe um pouco
        }
        foreach (var (index, shift) in _dividers)
            if (index < offsets.Length) shift.X = offsets[index] - widths[index] * (scales[index] - 1) / 2;
        if (_hovered != null) ShowLabel(_hovered);
        var left_ = Math.Max(0, -(offsets[0] - widths[0] * (scales[0] - 1) / 2));
        var right = Math.Max(0, offsets[^1] + widths[^1] * (scales[^1] - 1) / 2);
        _card.Margin = new Thickness(Math.Max(0, _spare - left_), 0, Math.Max(0, _spare - right), 0);
    }

    private void ShowLabel(Slot? slot)
    {
        if (slot is null) { _label.Opacity = 0; return; }
        _labelText.Text = slot.Name.Length > 40 ? slot.Name[..40] + "…" : slot.Name;
        _label.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        var center = slot.Button.TranslatePoint(new Point(slot.Button.Width / 2, 0), this).X +
            (slot.Utility ? 0 : slot.Shift.X);
        Canvas.SetLeft(_label, Math.Clamp(center - _label.DesiredSize.Width / 2, 0, Math.Max(0, Width - _label.DesiredSize.Width)));
        Canvas.SetTop(_label, 0);
        _label.Opacity = 1;
    }

    /// <summary>Usado pelas capturas da compilação para mostrar a onda.</summary>
    public void PreviewPointer(int index)
    {
        if (_slots.Count == 0) return;
        var slot = _slots[Math.Clamp(index, 0, _slots.Count - 1)];
        _pointer = Center(slot);
        foreach (var s in _slots) s.Wave = new Spring(s.Utility ? 1 : DockWave.Scale(Center(s) - _pointer.Value, _icon * 2.6, Max));
        Apply_();
        ShowLabel(slot);
    }

    /// <summary>Medidas para as capturas: centro dos ícones em relação ao centro da barra e glifos que faltam na fonte.</summary>
    public IEnumerable<string> LayoutReport()
    {
        UpdateLayout(); // mede depois de a dock remontada ser posicionada
        var middle = _card.TranslatePoint(new Point(0, _card.ActualHeight / 2), this).Y;
        new Typeface("Segoe MDL2 Assets").TryGetGlyphTypeface(out var font);
        foreach (var slot in _slots)
        {
            if (slot.Utility) continue;
            var icon = (FrameworkElement)((Border)((StackPanel)slot.Button.Content).Children[0]).Child;
            var y = icon.TranslatePoint(new Point(0, icon.DesiredSize.Height / 2), this).Y - middle;
            var missing = icon is TextBlock t && font is not null && !font.CharacterToGlyphMap.ContainsKey(t.Text[0]) ? " glifo-ausente" : "";
            yield return $"dock {slot.Name}: {y:0.0}{missing}";
        }
    }

    // ---------- recolher na borda ----------
    private void Hide_()
    {
        if (_collapsed || _flyout != null) return;
        StopPreview();
        _collapsed = true;
        if (_shell.Settings.HideTaskbar) _handle.Height = 3;
        _hovered = null;
        _label.Opacity = 0;
        Motion.Vanish(_body, () => { if (_collapsed) { _body.Visibility = Visibility.Hidden; _handle.Visibility = Visibility.Visible; } }, _barHeight);
    }

    private void Show_()
    {
        var was = _collapsed;
        _collapsed = false;
        // Uma ponte quase transparente evita perder o hover entre a borda e o cartão.
        _handle.Visibility = AutoCollapse && _shell.Settings.HideTaskbar ? Visibility.Visible : Visibility.Collapsed;
        if (_handle.Visibility == Visibility.Visible) _handle.Height = 7;
        _body.Visibility = Visibility.Visible;
        if (was) Motion.Appear(_body, _barHeight * 0.6);
    }
}


