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

namespace Lume.Desktop.Widgets;

/// <summary>
/// Dock: Iniciar, apps fixados e abertos, lixeira, volume e relógio. Os ícones crescem em onda
/// seguindo o ponteiro; o nome aparece acima. Pode ficar na área de trabalho, sobre os apps ou recolher.
/// </summary>
public sealed class DockView : Grid
{
    private const double Max = 1.22, Lift = 5;

    private sealed class Slot
    {
        public required Button Button;
        public required string Name;
        public double Width;
        public Spring Wave = new(1);
        public readonly ScaleTransform Scale = new(1, 1);
        public readonly TranslateTransform Shift = new();
        public Ellipse? Dot;
        public DockEntry? Entry;
        public string? Path; // app aberto, não fixado
    }

    private readonly Shell _shell;
    private readonly Border _card = new() { VerticalAlignment = VerticalAlignment.Bottom };
    private readonly StackPanel _row = new() { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Bottom, HorizontalAlignment = HorizontalAlignment.Center };
    private readonly Grid _body = new();
    private readonly Border _handle = new() { Width = 180, Height = 16, VerticalAlignment = VerticalAlignment.Bottom, HorizontalAlignment = HorizontalAlignment.Center, Visibility = Visibility.Collapsed };
    private readonly Canvas _labels = new() { IsHitTestVisible = false };
    private readonly Border _label = new() { CornerRadius = new CornerRadius(8), Padding = new Thickness(10, 3, 10, 4), Opacity = 0 };
    private readonly TextBlock _labelText = new() { FontSize = 12 };
    private readonly TextBlock _clock = new() { VerticalAlignment = VerticalAlignment.Center, FontSize = 13 };
    private readonly Border _clockBox;
    private readonly List<Slot> _slots = [];
    private readonly DispatcherTimer _running = new() { Interval = TimeSpan.FromSeconds(2) };
    private readonly DispatcherTimer _hide = new() { Interval = TimeSpan.FromMilliseconds(700) };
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
        _card.SetResourceReference(Border.StyleProperty, "Card");
        _card.Padding = new Thickness(0);
        _card.CornerRadius = new CornerRadius(22);
        _body.Children.Add(_card);
        _body.Children.Add(_row);
        _label.SetResourceReference(Border.BackgroundProperty, "SurfaceBrush");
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
        _clock.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
        _clockBox = new Border { Child = _clock, Padding = new Thickness(10, 0, 0, 0) };

        var own = new ContextMenu();
        var toggle = new MenuItem();
        toggle.Click += (_, _) => { _shell.Settings.HideTaskbar = !_shell.Settings.HideTaskbar; _shell.Apply(); };
        own.Items.Add(toggle);
        own.Opened += (_, _) => toggle.Header = _shell.Settings.HideTaskbar ? "Mostrar a barra do Windows" : "Esconder a barra do Windows";
        _card.ContextMenu = own;

        AllowDrop = true;
        Drop += OnDrop;
        MouseMove += (_, e) => Point_(e.GetPosition(_row).X);
        MouseEnter += (_, _) => { _hide.Stop(); if (_collapsed) Show_(); };
        MouseLeave += (_, _) => { Point_(null); if (_shell.Settings.DockMode == "recolher") _hide.Start(); };
        KeyboardNavigation.SetDirectionalNavigation(_row, KeyboardNavigationMode.Cycle);
        _running.Tick += (_, _) => Refresh(false);
        _hide.Tick += (_, _) =>
        {
            if (IsMouseOver || IsKeyboardFocusWithin || Mouse.Captured is not null || _slots.Any(s => s.Button.ContextMenu?.IsOpen == true)) return;
            _hide.Stop();
            Hide_();
        };
        IsVisibleChanged += (_, _) => { if (IsVisible) _running.Start(); else _running.Stop(); };
        Rebuild();
    }

    public void SetClock(DateTime now) => _clock.Text = now.ToString(_shell.Settings.Use24Hours ? "HH:mm" : "h:mm", Dates.PtBr);

    // ---------- conteúdo ----------
    public void Rebuild() => Refresh(true);

    private void Refresh(bool force)
    {
        var s = _shell.Settings;
        _windows = Native.AppWindows();
        var pinned = s.DockItems.Select(e => DockService.CachedExecutable(e.Target)).Where(x => x is not null)
            .Select(x => System.IO.Path.GetFileName(x!)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var open = s.DockRunning
            ? _windows.GroupBy(w => w.Path, StringComparer.OrdinalIgnoreCase)
                .Where(g => !pinned.Contains(System.IO.Path.GetFileName(g.Key))).Select(g => g.Key)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase).ToList()
            : [];
        var signature = string.Join("|", open);
        if (force || signature != _signature) { _signature = signature; Build(open); }
        foreach (var slot in _slots.Where(x => x.Dot is not null))
            slot.Dot!.Visibility = WindowsFor(slot).Count > 0 ? Visibility.Visible : Visibility.Hidden;
    }

    private void Build(List<string> open)
    {
        var s = _shell.Settings;
        _icon = s.DockSize switch { 0 => 30, 2 => 50, _ => 40 };
        _barHeight = _icon + 24;
        _row.Children.Clear();
        _slots.Clear();

        Add(Fixed("Iniciar", StartIcon(), () => Native.WindowsKey()));
        Add(Fixed(Branding.AppName, Glyph("\uE71D"), () => _shell.OpenPanel()));
        Separator();

        var slotWidth = _icon + 10;
        var room = Math.Max(4, (int)((SystemParameters.WorkArea.Width - 460) / slotWidth));
        foreach (var entry in s.DockItems.Take(room)) Add(Pinned(entry));
        if (open.Count > 0 && s.DockItems.Count > 0) Separator();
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
        Add(Fixed("Lixeira", Glyph("\uE74D"), () => Start("explorer.exe", "shell:RecycleBinFolder")));
        Add(Fixed("Volume e rede", Glyph("\uE767"), () => Native.WindowsKey(0x41)));
        if (s.HideTaskbar) Add(Fixed("Notificações e calendário", Glyph("\uEA8F"), () => Native.WindowsKey(0x4E)));
        _clockBox.Height = _barHeight;
        _row.Children.Add(_clockBox);
        SetClock(DateTime.Now);

        // folga para os ícones crescerem para os lados e para cima sem mudar o tamanho da janela
        _spare = Math.Ceiling(_icon * (Max - 1) * 2);
        _row.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        Width = Math.Ceiling(_row.DesiredSize.Width) + 2 * (_spare + 10);
        Height = _barHeight + _icon * (Max - 1) + 34;
        _card.Height = _barHeight;
        _card.Margin = new Thickness(_spare, 0, _spare, 0);
        if (s.DockMode != "recolher") Show_(); else if (!IsMouseOver) Hide_();
    }

    private void Separator()
    {
        var line = new Border { Width = 1, Height = _icon * 0.7, Margin = new Thickness(5, 0, 5, (_barHeight - _icon * 0.7) / 2), VerticalAlignment = VerticalAlignment.Bottom };
        line.SetResourceReference(Border.BackgroundProperty, "OutlineBrush");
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
        var t = new TextBlock { Text = g, FontSize = _icon * 0.55, Width = _icon, TextAlignment = TextAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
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
        var dot = new Ellipse { Width = 5, Height = 5, Margin = new Thickness(0, 3, 0, 4), Visibility = Visibility.Hidden };
        dot.SetResourceReference(Shape.FillProperty, "AccentBrush");
        var stack = new StackPanel { Margin = new Thickness(0, 12, 0, 0) }; // 12 em cima = ponto aberto embaixo
        stack.Children.Add(new Border { Height = _icon, Child = icon });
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

    private Slot Pinned(DockEntry entry)
    {
        var exists = DockService.Exists(entry);
        var icon = exists ? Picture(entry.Target, DockService.IsLink(entry.Target) ? "\uE774" : "\uE7C3") : Glyph("\uE783");
        var slot = Make(exists ? entry.Name : entry.Name + " (não encontrado)", icon, () => Open(entry));
        slot.Entry = entry;
        var menu = new ContextMenu();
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
        var info = FileVersionInfo.GetVersionInfo(path);
        var name = string.IsNullOrWhiteSpace(info.FileDescription) ? System.IO.Path.GetFileNameWithoutExtension(path) : info.FileDescription!;
        var slot = Make(name, Picture(path, "\uE7C4"), () => ActivateFirst(path));
        slot.Path = path;
        var menu = new ContextMenu();
        Item(menu, "Fixar no dock", () => _shell.AddDock(path));
        slot.Button.ContextMenu = menu;
        return slot;
    }

    private void Add(Slot slot)
    {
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
        var exe = slot.Path ?? (slot.Entry is { } e ? DockService.CachedExecutable(e.Target) : null);
        if (exe is null) return [];
        var name = System.IO.Path.GetFileName(exe);
        return _windows.Where(w => System.IO.Path.GetFileName(w.Path).Equals(name, StringComparison.OrdinalIgnoreCase))
            .Select(w => (w.Hwnd, w.Title)).ToList();
    }

    private void Choose(Button anchor, List<(IntPtr Hwnd, string Title)> windows, Action? another)
    {
        if (windows.Count == 1)
        {
            // clicar no app que já está na frente minimiza, como na barra do Windows
            if (windows[0].Hwnd == _shell.LastForeground) { Native.Minimize(windows[0].Hwnd); _shell.LastForeground = IntPtr.Zero; }
            else Native.Activate(windows[0].Hwnd);
            return;
        }
        var items = windows.Select(w => (w.Title, (Action)(() => Native.Activate(w.Hwnd))));
        ShowMenu(anchor, another is null ? items : items.Append(("Abrir nova janela", another)));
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
        if (windows.Count == 0) Launch(entry);
        else Choose(anchor, windows, () => Launch(entry));
    }

    private void Launch(DockEntry entry)
    {
        if (!DockService.Launch(entry))
            ShowMenu(_slots[0].Button, [("Não consegui abrir. Localizar novamente…", () => _shell.RelocateDock(entry))]);
    }

    private static void Start(string file, string arguments) =>
        Process.Start(new ProcessStartInfo(file, arguments) { UseShellExecute = true })?.Dispose();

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
    private double Center(Slot slot) => slot.Button.TranslatePoint(new Point(slot.Button.Width / 2, 0), _row).X;

    private void Point_(double? x)
    {
        if (x is not null) _pointer = x;
        var magnify = x is not null && _shell.Settings.DockMagnify && !Motion.Reduced;
        Slot? nearest = null;
        foreach (var slot in _slots)
        {
            var d = x is { } p ? Center(slot) - p : double.MaxValue;
            slot.Wave.Target = magnify ? DockWave.Scale(d, _icon * 2.6, Max) : 1;
            if (Math.Abs(d) <= slot.Width / 2) nearest = slot;
        }
        ShowLabel(nearest);
        if (Motion.Reduced) { foreach (var slot in _slots) slot.Wave = new Spring(slot.Wave.Target); Apply_(); }
        else if (!_animating) { _animating = true; _frame = TimeSpan.Zero; CompositionTarget.Rendering += Step; }
    }

    private void Step(object? sender, EventArgs e)
    {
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
        var left_ = Math.Max(0, -(offsets[0] - widths[0] * (scales[0] - 1) / 2));
        var right = Math.Max(0, offsets[^1] + widths[^1] * (scales[^1] - 1) / 2);
        _card.Margin = new Thickness(Math.Max(0, _spare - left_), 0, Math.Max(0, _spare - right), 0);
    }

    private void ShowLabel(Slot? slot)
    {
        if (slot is null) { _label.Opacity = 0; return; }
        _labelText.Text = slot.Name.Length > 40 ? slot.Name[..40] + "…" : slot.Name;
        _label.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        var center = slot.Button.TranslatePoint(new Point(slot.Button.Width / 2, 0), this).X + slot.Shift.X;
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
        foreach (var s in _slots) s.Wave = new Spring(DockWave.Scale(Center(s) - _pointer.Value, _icon * 2.6, Max));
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
            var icon = (FrameworkElement)((Border)((StackPanel)slot.Button.Content).Children[0]).Child;
            var y = icon.TranslatePoint(new Point(0, icon.DesiredSize.Height / 2), this).Y - middle;
            var missing = icon is TextBlock t && font is not null && !font.CharacterToGlyphMap.ContainsKey(t.Text[0]) ? " glifo-ausente" : "";
            yield return $"dock {slot.Name}: {y:0.0}{missing}";
        }
    }

    // ---------- recolher na borda ----------
    private void Hide_()
    {
        if (_collapsed) return;
        _collapsed = true;
        _label.Opacity = 0;
        Motion.Vanish(_body, () => { if (_collapsed) { _body.Visibility = Visibility.Hidden; _handle.Visibility = Visibility.Visible; } }, _barHeight);
    }

    private void Show_()
    {
        var was = _collapsed;
        _collapsed = false;
        _handle.Visibility = Visibility.Collapsed;
        _body.Visibility = Visibility.Visible;
        if (was) Motion.Appear(_body, _barHeight * 0.6);
    }
}
