using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;

namespace Lume.Desktop.Views;

internal enum DockPage { Start, Search, Windows, Controls, Audio, Calendar, Status }

/// <summary>Painel transitório da dock, sem botão na barra de tarefas ou entrada no Alt+Tab.</summary>
internal sealed class DockFlyout : DesktopWindow
{
    private readonly Shell _shell;
    private readonly Action<DockEntry> _open;
    private readonly Func<string[]> _status;
    private readonly StackPanel _page = new();
    private readonly Border _card = new();
    private readonly TextBlock _title = Text("", 18, true);
    private readonly ScrollViewer _scroll;
    private readonly DispatcherTimer _poll = new() { Interval = TimeSpan.FromSeconds(1) };
    private Action? _update;
    private bool _closing;
    private int _revision;
    public Button Anchor { get; }

    public DockFlyout(Shell shell, Button anchor, DockPage page, Action<DockEntry> open, Func<string[]> status)
        : base("Controles")
    {
        _shell = shell;
        _open = open;
        _status = status;
        Anchor = anchor;
        Owner = Window.GetWindow(anchor);
        AlwaysOnTop = Topmost = ShowActivated = true;
        foreach (var key in Owner.Resources.Keys) Resources[key] = Owner.Resources[key];
        var settings = shell.Settings;
        var monitor = Monitor();
        var zoom = Math.Min(settings.TextScale, Math.Max(.75, monitor.Work.W / monitor.Scale / 425));
        Zoom = zoom;
        var root = new DockPanel();
        root.SetResourceReference(System.Windows.Documents.TextElement.ForegroundProperty, "TextBrush");
        var header = new DockPanel { Margin = new Thickness(0, 0, 0, 12) };
        var close = Command("Fechar", "\uE8BB", Close);
        DockPanel.SetDock(close, Dock.Right);
        header.Children.Add(close);
        header.Children.Add(_title);
        DockPanel.SetDock(header, Dock.Top);
        root.Children.Add(header);
        _scroll = new ScrollViewer
        {
            HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            MaxHeight = Math.Clamp((monitor.Work.H / monitor.Scale - 130) / zoom - 96, 130, 424),
            Content = _page
        };
        root.Children.Add(_scroll);
        _card.SetResourceReference(StyleProperty, "Card");
        _card.Width = Math.Min(398, (monitor.Work.W / monitor.Scale - 2 * Pad) / zoom);
        _card.Padding = new Thickness(17, 13, 17, 16);
        _card.CornerRadius = new CornerRadius(21);
        _card.Child = root;
        Body = _card;
        BindGlass(() => _card);
        ConfigureGlass(settings.Acrylic && !settings.Solid, settings.DarkControls ||
            Looks.IsDark(settings.ThemeMode, DateTime.Now) || Looks.AlwaysDark(settings.Look));
        SizeChanged += (_, _) => Reposition();
        Loaded += (_, _) =>
        {
            Reposition();
            Motion.Appear(_card, 9);
            FocusSearch();
        };
        _poll.Tick += (_, _) => _update?.Invoke();
        PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) { e.Handled = true; Close(); } };
        Deactivated += (_, _) =>
        {
            if (!_closing && !(Owner.IsMouseOver && Mouse.LeftButton == MouseButtonState.Pressed)) Close();
        };
        Closing += (_, _) => { _closing = true; _revision++; _poll.Stop(); _update = null; };
        ShowPage(page);
    }

    private MonitorArea Monitor()
    {
        var pt = Anchor.PointToScreen(new Point(Anchor.ActualWidth / 2, 0));
        var monitors = Native.Monitors();
        return monitors.FirstOrDefault(m => pt.X >= m.Work.X && pt.X < m.Work.Right &&
            pt.Y >= m.Work.Y && pt.Y < m.Work.Bottom) ?? monitors.FirstOrDefault() ??
            new MonitorArea("", new Box(0, 0, SystemParameters.WorkArea.Width, SystemParameters.WorkArea.Height), 1, true);
    }

    private void Reposition()
    {
        if (_closing || Handle == 0 || !Anchor.IsVisible || PresentationSource.FromVisual(Anchor) == null) return;
        var monitor = Monitor();
        var a = Anchor.PointToScreen(new Point());
        var b = Anchor.PointToScreen(new Point(Anchor.ActualWidth, Anchor.ActualHeight));
        var pos = DockPanels.Place(monitor.Work, new Box(a.X, a.Y, b.X - a.X, b.Y - a.Y),
            ActualWidth * monitor.Scale, ActualHeight * monitor.Scale, 6 * monitor.Scale);
        MoveToPixels(pos.X, pos.Y);
    }

    private static TextBlock Text(string value, double size = 14, bool bold = false, bool soft = false)
    {
        var t = new TextBlock { Text = value, FontSize = size, FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal,
            TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center };
        t.SetResourceReference(TextBlock.ForegroundProperty, soft ? "Text2Brush" : "TextBrush");
        return t;
    }

    private static TextBlock Symbol(string glyph, int size = 17)
    {
        var text = Text(glyph, size);
        text.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
        text.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush");
        text.HorizontalAlignment = HorizontalAlignment.Center;
        return text;
    }

    private static Button Command(string name, string glyph, Action run)
    {
        var button = new Button { Content = Symbol(glyph, 15), ToolTip = name, Width = 32, Height = 32, Padding = new Thickness(0) };
        AutomationProperties.SetName(button, name);
        button.Click += (_, _) => run();
        return button;
    }

    private static Button Row(string label, string glyph, Action run, string? note = null)
    {
        var body = new DockPanel();
        var icon = Symbol(glyph);
        icon.Width = 29;
        icon.Margin = new Thickness(0, 0, 8, 0);
        body.Children.Add(icon);
        var lines = new StackPanel();
        lines.Children.Add(Text(label, 14, true));
        if (note != null) lines.Children.Add(Text(note, 12, false, true));
        body.Children.Add(lines);
        var button = new Button { Content = body, Padding = new Thickness(6, 7, 8, 7), MinHeight = 38,
            HorizontalContentAlignment = HorizontalAlignment.Stretch, ToolTip = label };
        AutomationProperties.SetName(button, label);
        button.Click += (_, _) => run();
        return button;
    }

    private void Caption(string value)
    {
        var label = Text(value, 12, true, true);
        label.Margin = new Thickness(5, 13, 5, 5);
        _page.Children.Add(label);
    }

    private void Run(Action action)
    {
        if (_closing) return;
        Close();
        Dispatcher.BeginInvoke(action);
    }

    private TextBox? _query;
    private void FocusSearch()
    {
        if (_query != null && !_closing) _query.Focus();
    }

    private void ShowPage(DockPage page)
    {
        _revision++;
        _poll.Stop();
        _update = null;
        _query = null;
        _page.Children.Clear();
        _scroll.ScrollToTop();
        _scroll.Height = page is DockPage.Start or DockPage.Search ? _scroll.MaxHeight : double.NaN;
        _title.Text = page switch
        {
            DockPage.Start => "Iniciar", DockPage.Search => "Pesquisar", DockPage.Windows => "Janelas abertas",
            DockPage.Audio => "Som", DockPage.Calendar => "Calendário e avisos", DockPage.Status => "Sistema",
            _ => "Central do Lume"
        };
        Title = "Lume · " + _title.Text;
        switch (page)
        {
            case DockPage.Start: case DockPage.Search: Launcher(page == DockPage.Start); break;
            case DockPage.Audio: Audio(); break;
            case DockPage.Calendar: Calendar(); break;
            case DockPage.Windows: Windows(); break;
            case DockPage.Status: Status(); break;
            default: Controls(); break;
        }
        if (_update != null) _poll.Start();
        if (IsLoaded) { Motion.Appear(_page, 4); FocusSearch(); }
    }

    private void Tiles(params (string Label, string Glyph, Action Run)[] choices)
    {
        var grid = new UniformGrid { Columns = 3 };
        foreach (var (label, glyph, run) in choices)
        {
            var stack = new StackPanel();
            stack.Children.Add(Symbol(glyph, 22));
            var text = Text(label, 12, true);
            text.Margin = new Thickness(0, 7, 0, 0);
            text.TextAlignment = TextAlignment.Center;
            stack.Children.Add(text);
            var button = new Button { Content = stack, Margin = new Thickness(3), Height = 71,
                Padding = new Thickness(3), HorizontalContentAlignment = HorizontalAlignment.Stretch, ToolTip = label };
            button.SetResourceReference(BackgroundProperty, "FieldBrush");
            AutomationProperties.SetName(button, label);
            button.Click += (_, _) => run();
            grid.Children.Add(button);
        }
        _page.Children.Add(grid);
    }

    private void Controls()
    {
        Tiles(("Iniciar", "\uE80F", () => ShowPage(DockPage.Start)),
            ("Pesquisar", "\uE721", () => ShowPage(DockPage.Search)),
            ("Janelas", "\uE7C4", () => ShowPage(DockPage.Windows)),
            ("Som", "\uE767", () => ShowPage(DockPage.Audio)),
            ("Sistema", "\uE770", () => ShowPage(DockPage.Status)),
            ("Calendário", "\uE787", () => ShowPage(DockPage.Calendar)));
        Caption("Atalhos");
        _page.Children.Add(Row("Configurar dock", "\uE713", () => Run(() => _shell.OpenPanel("dock"))));
        _page.Children.Add(Row("Bandeja do Windows", "\uE70E", () => Run(_shell.OpenWindowsTray),
            _shell.Settings.HideTaskbar ? "Mostrar a barra original por 15 segundos" : "Acessar os ícones do Windows"));
    }

    private void Status()
    {
        var lines = new StackPanel();
        _page.Children.Add(lines);
        string last = "";
        _update = () =>
        {
            var values = _status();
            var key = string.Join("|", values);
            if (last == key) return;
            last = key;
            lines.Children.Clear();
            foreach (var value in values.Where(v => !string.IsNullOrWhiteSpace(v)))
            {
                var text = Text(value, 14, true);
                text.Margin = new Thickness(8, 9, 8, 9);
                lines.Children.Add(text);
            }
        };
        _update();
        Caption("Controles");
        _page.Children.Add(Row("Som", "\uE767", () => ShowPage(DockPage.Audio)));
        _page.Children.Add(Row("Central do Lume", "\uE80F", () => ShowPage(DockPage.Controls)));
    }

    private void Audio()
    {
        var row = new DockPanel { Margin = new Thickness(2, 0, 2, 12) };
        var level = Text("", 16, true);
        DockPanel.SetDock(level, Dock.Right);
        row.Children.Add(level);
        row.Children.Add(Text("Saída padrão", 14, true));
        _page.Children.Add(row);
        var volume = new Slider { Minimum = 0, Maximum = 100, LargeChange = 5, SmallChange = 1, Height = 32 };
        volume.SetResourceReference(StyleProperty, "Seek");
        AutomationProperties.SetName(volume, "Volume do sistema");
        var mute = new Button { Margin = new Thickness(0, 8, 0, 0), Height = 37 };
        mute.SetResourceReference(BackgroundProperty, "FieldBrush");
        _page.Children.Add(volume);
        _page.Children.Add(mute);
        var reading = false;
        void Paint(OutputVolume.State? state)
        {
            reading = true;
            try
            {
                mute.IsEnabled = volume.IsEnabled = state.HasValue;
                level.Text = state.HasValue ? $"{state.Value.Percent:0}%" : "Indisponível";
                mute.Content = state?.Muted == true ? "Reativar som" : "Silenciar";
                if (state is { } value && !volume.IsMouseCaptureWithin) volume.Value = value.Percent;
            }
            finally { reading = false; }
        }
        volume.ValueChanged += (_, _) =>
        {
            if (!reading && volume.IsEnabled && IsLoaded && !_closing)
                Paint(OutputVolume.Set(volume.Value));
        };
        mute.Click += (_, _) => Paint(OutputVolume.ToggleMute());
        Caption("Reprodução");
        var media = _shell.Media;
        var track = Text("", 14, true);
        var artist = Text("", 12, false, true);
        var names = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(5, 0, 0, 0) };
        names.Children.Add(track);
        names.Children.Add(artist);
        var player = new DockPanel();
        var buttons = new StackPanel { Orientation = Orientation.Horizontal };
        var prev = Command("Anterior", "\uE892", media.Previous);
        var play = Command("Reproduzir ou pausar", "\uE768", media.Toggle);
        var next = Command("Próxima", "\uE893", media.Next);
        buttons.Children.Add(prev);
        buttons.Children.Add(play);
        buttons.Children.Add(next);
        DockPanel.SetDock(buttons, Dock.Right);
        player.Children.Add(buttons);
        player.Children.Add(names);
        _page.Children.Add(player);
        _update = () =>
        {
            if (!volume.IsMouseCaptureWithin) Paint(OutputVolume.Read());
            track.Text = media.HasMedia ? media.Title : "Nenhuma mídia ativa";
            artist.Text = media.HasMedia ? media.Artist : "";
            ((TextBlock)play.Content).Text = media.Playing ? "\uE769" : "\uE768";
            prev.IsEnabled = media.CanPrevious;
            next.IsEnabled = media.CanNext;
            play.IsEnabled = media.CanToggle;
        };
        _update();
    }

    private void Calendar()
    {
        var now = DateTime.Today;
        var month = new DateTime(now.Year, now.Month, 1);
        var strip = new DockPanel();
        var name = Text("", 15, true);
        var days = new UniformGrid { Columns = 7, Margin = new Thickness(0, 7, 0, 0) };
        void Draw(int delta)
        {
            if (month.Year + delta is < 1 or > 9999) return;
            month = month.AddMonths(delta);
            name.Text = month.ToString("MMMM 'de' yyyy", Dates.PtBr);
            days.Children.Clear();
            void Day(string text, bool today = false, bool weekday = false)
            {
                var t = Text(text, 13, today || weekday, weekday);
                t.HorizontalAlignment = HorizontalAlignment.Center;
                var box = new Border { Child = t, CornerRadius = new CornerRadius(12), Height = 27, Margin = new Thickness(2) };
                if (today)
                {
                    box.SetResourceReference(Border.BackgroundProperty, "AccentBrush");
                    t.SetResourceReference(TextBlock.ForegroundProperty, "OnAccentBrush");
                }
                days.Children.Add(box);
            }
            foreach (var day in new[] { "Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb" }) Day(day, weekday: true);
            for (int i = 0; i < (int)month.DayOfWeek; i++) Day("");
            for (int d = 1; d <= DateTime.DaysInMonth(month.Year, month.Month); d++) Day(d.ToString(), month.AddDays(d - 1) == now);
        }
        var after = Command("Próximo mês", "\uE76C", () => Draw(1));
        var before = Command("Mês anterior", "\uE76B", () => Draw(-1));
        DockPanel.SetDock(after, Dock.Right);
        DockPanel.SetDock(before, Dock.Right);
        strip.Children.Add(after);
        strip.Children.Add(before);
        strip.Children.Add(name);
        _page.Children.Add(strip);
        _page.Children.Add(days);
        Draw(0);
        Caption("Conversas recentes");
        var alerts = new StackPanel();
        _page.Children.Add(alerts);
        _update = () =>
        {
            alerts.Children.Clear();
            if (_shell.Alerts.Recent.Count == 0)
            {
                var info = Text(_shell.Alerts.State, 13, false, true);
                info.TextWrapping = TextWrapping.Wrap;
                alerts.Children.Add(info);
            }
            foreach (var alert in _shell.Alerts.Recent)
                alerts.Children.Add(Text($"{alert.At.ToLocalTime():HH:mm}   {alert.App} · {alert.Title}", 13));
        };
        _update();
    }

    private static Action ActivateWindow(nint hwnd, uint pid) => () =>
    {
        Native.GetWindowThreadProcessId(hwnd, out var current);
        if (pid == current && current != 0) Native.Activate(hwnd);
    };

    private void Windows()
    {
        var windows = Native.AppWindows();
        if (windows.Count == 0) _page.Children.Add(Text("Nenhuma janela de outro app nesta área.", 13, false, true));
        foreach (var w in windows)
        {
            Native.GetWindowThreadProcessId(w.Hwnd, out var pid);
            var open = ActivateWindow(w.Hwnd, pid);
            var item = new DockPanel();
            var close = Command("Fechar " + w.Title, "\uE8BB", () => Run(() =>
            {
                if (!Native.RequestClose(w.Hwnd, pid)) MessageBox.Show("A janela não está mais disponível.", "Lume");
            }));
            DockPanel.SetDock(close, Dock.Right);
            item.Children.Add(close);
            item.Children.Add(Row(w.Title, "\uE737", () => Run(open), Path.GetFileNameWithoutExtension(w.Path)));
            _page.Children.Add(item);
        }
    }

    private sealed record Result(string Name, string Description, string Glyph, Action Invoke, bool Internal = false);

    private async void Launcher(bool start)
    {
        var revision = _revision;
        var query = _query = new TextBox { Padding = new Thickness(12, 9, 12, 9), FontSize = 15 };
        AutomationProperties.SetName(query, "Pesquisar aplicativos e janelas");
        var box = new Grid();
        box.Children.Add(query);
        var hint = Text("Buscar aplicativos e janelas", 14, false, true);
        hint.Margin = new Thickness(13, 0, 0, 0);
        hint.IsHitTestVisible = false;
        box.Children.Add(hint);
        _page.Children.Add(box);
        var results = new StackPanel();
        var top = new StackPanel();
        _page.Children.Add(top);
        var items = new List<Result>();
        void Add(string label, string glyph, Action run, bool local = false) => items.Add(new(label, "Lume", glyph, run, local));
        Add("Arquivos", "\uE8B7", () => _shell.OpenFiles());
        Add("Hoje", "\uE9D5", () => _shell.OpenPanel("tarefas"));
        Add("Configurações", "\uE713", () => _shell.OpenPanel());
        Add("Som", "\uE767", () => ShowPage(DockPage.Audio), true);
        Add("Calendário", "\uE787", () => ShowPage(DockPage.Calendar), true);
        Add("Janelas", "\uE7C4", () => ShowPage(DockPage.Windows), true);
        void Choose(Result item)
        {
            if (item.Internal) item.Invoke();
            else Run(item.Invoke);
        }
        if (start)
        {
            Tiles(items.Select(i => (i.Name, i.Glyph, (Action)(() => Choose(i)))).ToArray());
            var tiles = _page.Children[_page.Children.Count - 1];
            _page.Children.Remove(tiles);
            top.Children.Add(tiles);
        }
        foreach (var pin in _shell.Settings.DockItems)
            items.Add(new(pin.Name, "Fixado", "\uE718", () => _open(pin)));
        foreach (var w in Native.AppWindows())
        {
            Native.GetWindowThreadProcessId(w.Hwnd, out var pid);
            items.Add(new(w.Title, "Janela · " + Path.GetFileNameWithoutExtension(w.Path), "\uE737", ActivateWindow(w.Hwnd, pid)));
        }
        var caption = Text("", 12, true, true);
        caption.Margin = new Thickness(5, 10, 5, 5);
        _page.Children.Add(caption);
        _page.Children.Add(results);
        var loaded = false;
        List<Result> matches = [];
        var shown = 0;
        void More()
        {
            var end = Math.Min(matches.Count, shown + 20);
            while (shown < end)
            {
                var item = matches[shown++];
                results.Children.Add(Row(item.Name, item.Glyph, () => Choose(item), item.Description));
            }
            if (shown < matches.Count)
            {
                var more = new Button { Content = "Mostrar mais", Margin = new Thickness(0, 5, 0, 0) };
                more.Click += (_, _) => { results.Children.Remove(more); More(); };
                results.Children.Add(more);
            }
        }
        void Filter()
        {
            var empty = string.IsNullOrWhiteSpace(query.Text);
            hint.Visibility = query.Text.Length == 0 ? Visibility.Visible : Visibility.Hidden;
            top.Visibility = start && empty ? Visibility.Visible : Visibility.Collapsed;
            results.Children.Clear();
            var candidates = start && empty ? items.Where(i => i.Description != "Lume") : items;
            matches = DockPanels.Find(candidates, i => i.Name, query.Text).ToList();
            caption.Text = matches.Count == 0 ? (loaded ? "Nenhum resultado" : "Procurando aplicativos…")
                : empty ? "Atalhos, janelas e aplicativos" : matches.Count == 1 ? "1 resultado" : $"{matches.Count} resultados";
            shown = 0;
            More();
        }
        query.TextChanged += (_, _) => { Filter(); _scroll.ScrollToTop(); };
        query.PreviewKeyDown += (_, e) =>
        {
            if (matches.Count == 0 || string.IsNullOrWhiteSpace(query.Text) && e.Key == Key.Enter) return;
            if (e.Key == Key.Enter && !e.IsRepeat) { e.Handled = true; Choose(matches[0]); }
            else if (e.Key == Key.Down) { e.Handled = true; results.Children[0].Focus(); }
        };
        Filter();
        try
        {
            var catalog = await AppCatalog.Load();
            if (_closing || revision != _revision) return;
            var targets = _shell.Settings.DockItems.Select(i => i.Target).ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (var app in catalog)
            {
                if (!targets.Add(app.Target)) continue;
                items.Add(new(app.Name, "Aplicativo", "\uE71D", () =>
                {
                    if (!DockService.Launch(new DockEntry { Target = app.Target, Name = app.Name }))
                        MessageBox.Show("Não foi possível abrir " + app.Name + ".", "Lume");
                }));
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            if (_closing || revision != _revision) return;
        }
        loaded = true;
        Filter();
    }
}
