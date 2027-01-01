using System.ComponentModel;
using System.Net.NetworkInformation;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.ViewModels;
using Lume.Desktop.Views;
using Lume.Desktop.Widgets;
using Microsoft.Win32;

namespace Lume.Desktop.Services;

/// <summary>Junta tudo: preferências, tarefas, janelas do desktop, bandeja e temporizadores.</summary>
public sealed partial class Shell : IDisposable
{
    private readonly Application _app;
    private readonly SettingsFile _settingsFile;
    private readonly LumeStore _store;
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(20) };
    private readonly ClockViewModel _clock = new();
    private readonly DispatcherTimer _tick = new();
    private readonly DispatcherTimer _sync = new() { Interval = TimeSpan.FromSeconds(60) };
    private readonly DispatcherTimer _fullscreen = new() { Interval = TimeSpan.FromSeconds(3) };
    private readonly Dictionary<string, DesktopWindow> _windows = [];
    private readonly Native.WinEventProc _foregroundProc;
    private IntPtr _hook, _showHook;
    private readonly Native.WinEventProc _showProc;
    private readonly DispatcherTimer _barCheck = new() { Interval = TimeSpan.FromMilliseconds(250) };
    private bool _barQueued;
    private DockView _dock = null!;
    private MusicCard _music = null!;
    public AlertService Alerts { get; } = new();

    private TopBar _topBar = null!;
    private TodayViewModel _todayVm = null!, _barVm = null!;
    private TrayIcon _tray = null!;
    private PanelWindow? _panel;
    private DateOnly _day;
    private bool _hidden;

    private Dictionary<string, Placement>? _beforeEdit;
    private EditBar? _editBar;
    private string _selected = AppSettings.Clock;
    public bool SnapToGrid { get; set; }
    public bool Editing => _beforeEdit is not null;

    public AppSettings Settings { get; }
    public TaskService Tasks { get; }
    public JukiService Juki { get; }
    public MediaService Media { get; }
    public FocusTimer Focus { get; } = new(() => DateTime.UtcNow);
    public string DataFolder => _store.Folder;
    public event Action? SettingsChanged;

    public Shell(Application app)
    {
        _app = app;
        _settingsFile = new SettingsFile(App.DataFolder);
        Settings = _settingsFile.Load();
        _store = new LumeStore(App.DataFolder);
        Juki = new JukiService(_store, new DpapiProtector(), _http);
        Tasks = new TaskService(_store, Juki, () => DateOnly.FromDateTime(DateTime.Now));
        Media = new MediaService(app.Dispatcher) { WantLyrics = Settings.Lyrics };
        _foregroundProc = OnForeground;
        _showProc = OnWindowShown;
        _barCheck.Tick += (_, _) => CheckBar();
    }

    public void Start()
    {
        Media.WantLyrics = Settings.Lyrics && !_capturing;
        Motion.UserReduced = Settings.ReduceMotion;
        Motion.Bouncy = Settings.LiquidMotion;
        Settings.Widget(AppSettings.Dock).AlwaysOnTop = Settings.DockMode != "atras";
        // o programa pode ter mudado de pasta desde a última vez
        if (Settings.DefaultFiles && !_capturing) DefaultFiles.Apply(true, App.DataFolder);
        BuildWindows();
        _tray = new TrayIcon(this);
        Clipboard.Enable(Settings.ClipboardHistory);
        _day = Tasks.Today;
        _tick.Tick += (_, _) => Tick();
        _sync.Tick += async (_, _) => await Juki.SyncAsync();
        _fullscreen.Tick += (_, _) => CheckFullscreen();
        Juki.Changed += OnJukiChanged;
        Media.Changed += OnMedia;
        SystemEvents.DisplaySettingsChanged += OnDisplays;
        SystemEvents.PowerModeChanged += OnPower;
        SystemEvents.TimeChanged += OnTimeChanged;
        NetworkChange.NetworkAvailabilityChanged += OnNetwork;
        SystemParameters.StaticPropertyChanged += OnSystemParameter;
        _hook = Native.SetWinEventHook(3, 3, IntPtr.Zero, _foregroundProc, 0, 0, 0); // EVENT_SYSTEM_FOREGROUND

        if (!Settings.FirstRunDone)
        {
            var first = new FirstRunWindow(this);
            if (first.ShowDialog() != true) { Quit(); return; }
        }
        ShowWidgets();
        Tick();
        _sync.Start();
        _fullscreen.Start();
        _ = Media.StartAsync();
        if (Settings.ChatAlerts) _ = Alerts.StartAsync(ask: false);
        _ = Juki.SyncAsync();
        StartLive();
        if (_settingsFile.Recovered) _tray.Notify("As preferências estavam danificadas. Carreguei a última cópia íntegra.");
    }

    // ---------- Juki em tempo real ----------
    private readonly CancellationTokenSource _liveStop = new();
    private JukiLive? _live;
    public bool JukiLiveOn => _live?.Subscribed == true;

    private void StartLive()
    {
        var url = new Uri(Branding.JukiUrl.Replace("https://", "wss://") + "/realtime/v1/websocket?vsn=1.0.0&apikey=" + Branding.JukiKey);
        _live = new JukiLive(url, Juki.SessionAsync, () => _app.Dispatcher.InvokeAsync(() => Juki.SyncAsync()).Task.Unwrap());
        // com o aviso ligado, a conferência periódica vira só uma rede de segurança
        _live.StateChanged += () => OnUi(() => { _sync.Interval = JukiLiveOn ? TimeSpan.FromMinutes(5) : TimeSpan.FromSeconds(60); SettingsChanged?.Invoke(); });
        var live = _live;
        _ = Task.Run(() => live.RunAsync(_liveStop.Token));
    }

    // ---------- janelas ----------
    private void BuildWindows()
    {
        var clockCard = new ClockCard { DataContext = _clock };

        _todayVm = new TodayViewModel(Tasks, compact: true)
        {
            EditRequested = EditTask,
            SeeAllRequested = () => OpenPanel("tarefas"),
        };
        var today = new TodayCard { DataContext = _todayVm };

        _dock = new DockView(this);
        _dock.ForegroundChanged(Native.GetForegroundWindow());

        _barVm = new TodayViewModel(Tasks, compact: false) { EditRequested = EditTask };
        _topBar = new TopBar();
        _topBar.Tasks.DataContext = _barVm;
        _topBar.Attach(this);
        _music = new MusicCard(Media);

        Add(AppSettings.Clock, clockCard);
        Add(AppSettings.Today, today);
        Add(AppSettings.Music, _music);
        Add(AppSettings.Dock, _dock);
        Add(AppSettings.TopBar, _topBar);
        BuildDesk();
        ApplyTheme();
    }

    private void Add(string id, FrameworkElement body)
    {
        var w = new DesktopWindow(id) { Body = body };
        if (body is DockView dockView) dockView.AttachTo(w);
        w.BindGlass(() => body switch
        {
            DockView dock => dock.Surface,
            TopBar island => island.Surface,
            Border border => border,
            UserControl widget => (Border)widget.Content,
            _ => throw new InvalidOperationException("Widget sem superfície.")
        });
        w.SizeChanged += (_, _) => Place(w);
        w.DpiChanged += (_, _) => _app.Dispatcher.BeginInvoke(() => Place(w));
        w.PreviewKeyDown += EditKey;
        w.EditSurface.MouseLeftButtonDown += (_, e) => BeginDrag(w, e);
        w.EditSurface.MouseMove += (_, _) => Drag(w);
        w.EditSurface.LostMouseCapture += (_, _) => w.Lift(false);
        w.EditSurface.MouseLeftButtonUp += (_, _) => w.EditSurface.ReleaseMouseCapture();
        w.EditSurface.MouseRightButtonUp += (_, e) => { Select(w.WidgetId); EditMenu(w); e.Handled = true; };
        _windows[id] = w;
    }

    private bool ShouldShow(string id) =>
        !_hidden && Settings.Widget(id).Visible && (id != AppSettings.Music || Media.HasMedia || Editing);

    public void ShowWidgets()
    {
        _trayUntil = 0;
        foreach (var (id, w) in _windows)
        {
            var p = Settings.Widget(id);
            w.AlwaysOnTop = p.AlwaysOnTop || (id == AppSettings.Dock && Settings.HideTaskbar);
            w.Zoom = Settings.TextScale;
            if (!ShouldShow(id)) { w.Dismiss(); continue; }
            w.Reveal();
            w.UpdateLayout();
            Place(w);
            w.ApplyZOrder();
        }
        SyncDesk();
        CheckFullscreen();
    }

    private void Place(DesktopWindow w)
    {
        if (w.Handle == IntPtr.Zero || w.EditSurface.IsMouseCaptured) return;
        var edge = w.WidgetId == AppSettings.Dock && Settings.HideTaskbar && _dock.AutoCollapse && !Editing;
        var monitors = Native.Monitors(edge);
        if (monitors.Count == 0) return;
        var p = Settings.Widget(w.WidgetId);
        if (edge)
        {
            p = p.Clone();
            p.V = VAlign.Bottom;
            p.Y = 0;
        }
        var size = w.CardSize;
        var box = LayoutMath.Resolve(p, monitors, size.Width, size.Height);
        var s = LayoutMath.Pick(p, monitors).Scale;
        w.MoveToPixels(box.X - DesktopWindow.Pad * s, box.Y - DesktopWindow.Pad * s);
    }

    public void ToggleWidgets()
    {
        if (Editing) EndEdit(false);
        _hidden = !_hidden;
        ShowWidgets();
    }

    /// <summary>Traz tudo de volta para o monitor principal.</summary>
    public void Recover()
    {
        if (Editing) EndEdit(false);
        _hidden = false;
        foreach (var (id, _) in _windows)
        {
            var p = Settings.Widget(id);
            p.Monitor = null;
            if (!DeskIds.Contains(id)) p.Visible = true;
        }
        Save();
        ShowWidgets();
        foreach (var w in _windows.Values.Where(w => w.IsVisible)) w.RaiseOverDesktop();
    }

    public void SetVisible(string id, bool visible)
    {
        Settings.Widget(id).Visible = visible;
        if (visible) _hidden = false;
        Save();
        ShowWidgets();
    }

    private void OnWindowShown(IntPtr hook, uint ev, IntPtr hwnd, int obj, int child, uint thread, uint time)
    {
        if (_disposed || !_barCheck.IsEnabled || _barQueued || obj != 0 || child != 0 || hwnd == 0) return;
        if (Native.ClassName(hwnd) is not ("Shell_TrayWnd" or "Shell_SecondaryTrayWnd")) return;
        _barQueued = true;
        _app.Dispatcher.BeginInvoke(DispatcherPriority.Input, new Action(() =>
        {
            _barQueued = false;
            CheckBar();
        }));
    }

    private long _trayUntil;

    internal void OpenWindowsTray()
    {
        if (_capturing || _disposed) return;
        if (Settings.HideTaskbar && _barCheck.IsEnabled)
        {
            if (_hiding != null || !Taskbar.Protected)
            {
                _tray.Notify("A barra ainda está sendo ajustada. Tente novamente em instantes.");
                return;
            }
            _trayUntil = Environment.TickCount64 + 15_000;
            if (!Taskbar.ShowTray(App.DataFolder))
            {
                _trayUntil = 0;
                _tray.Notify("A bandeja não está disponível. Use Mostrar a barra do Windows no menu da dock.");
                return;
            }
            _windows[AppSettings.Dock].Hide();
        }
        Native.WindowsKey(0x42);
    }

    private void CheckBar()
    {
        if (_disposed || _capturing || !_barCheck.IsEnabled || !Settings.HideTaskbar ||
            !ShouldShow(AppSettings.Dock)) return;
        if (_trayUntil != 0)
        {
            if (Environment.TickCount64 < _trayUntil && Taskbar.Protected &&
                !Native.ForegroundIsFullscreen(_windows[AppSettings.Dock].Handle)) return;
            _trayUntil = 0;
            CheckFullscreen();
            return;
        }
        if (Taskbar.Visible && !Taskbar.Rehide(App.DataFolder) && _hiding == null) SyncTaskbar();
    }

    private void WatchBar(bool enable)
    {
        if (enable == _barCheck.IsEnabled) return;
        if (enable)
        {
            // EVENT_OBJECT_SHOW, WINEVENT_SKIPOWNPROCESS. O temporizador cobre eventos perdidos.
            _showHook = Native.SetWinEventHook(0x8002, 0x8002, 0, _showProc, 0, 0, 2);
            _barCheck.Start();
        }
        else
        {
            _trayUntil = 0;
            _barCheck.Stop();
            if (_showHook != 0) Native.UnhookWinEvent(_showHook);
            _showHook = 0;
        }
    }

    private void OnForeground(IntPtr hook, uint ev, IntPtr hwnd, int obj, int child, uint thread, uint time)
    {
        if (Editing || _disposed) return;
        _dock.ForegroundChanged(hwnd);
        if (Native.IsDesktop(hwnd))
        {
            foreach (var w in _windows.Values.Where(w => w.IsVisible)) w.RaiseOverDesktop();
            _ = RaiseAgainAsync();
        }
        else
        {
            Native.GetWindowThreadProcessId(hwnd, out var pid);

            if (pid != Environment.ProcessId) foreach (var w in _windows.Values.Where(w => w.IsVisible)) w.ApplyZOrder();
        }
        CheckFullscreen();
    }

    private async Task RaiseAgainAsync()
    {
        await Task.Delay(400);
        if (!Editing && Native.IsDesktop(Native.GetForegroundWindow()))
            foreach (var w in _windows.Values.Where(w => w.IsVisible)) w.RaiseOverDesktop();
    }

    /// <summary>A faixa e o que estiver "sempre visível" somem durante tela cheia e voltam depois.</summary>
    private void CheckFullscreen()
    {
        if (!_capturing && !_disposed) _dock.DesktopChanged(Native.IsDesktop(Native.GetForegroundWindow()));

        foreach (var (id, w) in _windows)
        {
            if (_capturing || !w.AlwaysOnTop || !ShouldShow(id)) continue;
            var full = (id == AppSettings.Dock && _trayUntil != 0 && Settings.HideTaskbar) || Native.ForegroundIsFullscreen(w.Handle);
            if (full && w.IsVisible) w.Hide();
            else if (!full && !w.IsVisible) { w.Reveal(); Place(w); w.ApplyZOrder(); }
        }
        SyncEffects();
        SyncTaskbar();
    }

    public void OpenTopBar()
    {
        _hidden = false;
        Settings.Widget(AppSettings.TopBar).Visible = true;
        Save();
        ShowWidgets();
        _topBar.Expand();
        var w = _windows[AppSettings.TopBar];
        w.Activate();
        _topBar.MoveFocus(new TraversalRequest(FocusNavigationDirection.First));
    }

    // ---------- edição de posição ----------
    private static readonly string[] Editable = [AppSettings.Clock, AppSettings.Today, AppSettings.Music, AppSettings.Dock, .. DeskIds];

    public void BeginEdit()
    {
        if (Editing) return;
        _hidden = false;
        _beforeEdit = Editable.ToDictionary(id => id, id => Settings.Widget(id).Clone());
        ShowWidgets();
        _editBar = new EditBar(this);
        _editBar.PreviewKeyDown += EditKey;
        _editBar.Closed += (_, _) => { if (Editing) EndEdit(false); };
        _selected = Editable.First(id => _windows[id].IsVisible || id == AppSettings.Clock);
        Select(_selected);
        _editBar.Show();
        _editBar.Activate();
    }

    public void Select(string id)
    {
        _selected = id;
        foreach (var e in Editable) _windows[e].SetEditing(true, e == id);
        _editBar?.Highlight(id);
    }

    public void EndEdit(bool keep)
    {
        if (_beforeEdit is null) return;
        var before = _beforeEdit;
        _beforeEdit = null;
        if (!keep) foreach (var (id, p) in before) Settings.Widgets[id] = p;
        foreach (var id in Editable) _windows[id].SetEditing(false);
        var bar = _editBar;
        _editBar = null;
        bar?.Close();
        Save();
        ShowWidgets();
    }

    private Point _grab;

    private void BeginDrag(DesktopWindow w, MouseButtonEventArgs e)
    {
        Select(w.WidgetId);
        Native.GetCursorPos(out var c);
        Native.GetWindowRect(w.Handle, out var r);
        _grab = new Point(c.X - r.Left, c.Y - r.Top);
        w.EditSurface.CaptureMouse();
        w.Lift(true);
        w.Focus();
        e.Handled = true;
    }

    private void Drag(DesktopWindow w)
    {
        if (!w.EditSurface.IsMouseCaptured) return;
        Native.GetCursorPos(out var c);
        var monitors = Native.Monitors();
        var m = monitors.FirstOrDefault(a => c.X >= a.Work.X && c.X < a.Work.Right && c.Y >= a.Work.Y && c.Y < a.Work.Bottom)
                ?? monitors.First(a => a.Primary);
        var size = w.CardSize;
        var pad = DesktopWindow.Pad * m.Scale;
        var box = new Box(c.X - _grab.X + pad, c.Y - _grab.Y + pad, size.Width * m.Scale, size.Height * m.Scale);
        if (!Keyboard.Modifiers.HasFlag(ModifierKeys.Alt))
            box = LayoutMath.Snap(box, Editable.Where(id => id != w.WidgetId && _windows[id].IsVisible).Select(id => CardBox(_windows[id], monitors)), m, SnapToGrid);
        w.MoveToPixels(box.X - pad, box.Y - pad);
        var p = Settings.Widget(w.WidgetId);
        LayoutMath.Capture(p, box, monitors);
    }

    private Box CardBox(DesktopWindow w, IReadOnlyList<MonitorArea> monitors)
    {
        var size = w.CardSize;
        return LayoutMath.Resolve(Settings.Widget(w.WidgetId), monitors, size.Width, size.Height);
    }

    private void EditKey(object sender, KeyEventArgs e)
    {
        if (!Editing) return;
        var step = Keyboard.Modifiers.HasFlag(ModifierKeys.Shift) ? 10 : 1;
        var (dx, dy) = e.Key switch
        {
            Key.Left => (-step, 0), Key.Right => (step, 0), Key.Up => (0, -step), Key.Down => (0, step), _ => (0, 0),
        };
        if (e.Key == Key.Escape) { EndEdit(false); e.Handled = true; }
        else if (e.Key == Key.Enter && sender is EditBar && Keyboard.FocusedElement is not System.Windows.Controls.Button) { EndEdit(true); e.Handled = true; }
        else if (dx != 0 || dy != 0)
        {
            var w = _windows[_selected];
            if (w.IsVisible)
            {
                var monitors = Native.Monitors();
                var p = Settings.Widget(_selected);
                var box = CardBox(w, monitors);
                var s = LayoutMath.Pick(p, monitors).Scale;
                LayoutMath.Capture(p, box with { X = box.X + dx * s, Y = box.Y + dy * s }, monitors);
                Place(w);
            }
            e.Handled = true;
        }
    }

    private void EditMenu(DesktopWindow w)
    {
        var menu = new ContextMenu();
        void Item(string header, Action run) { var m = new MenuItem { Header = header }; m.Click += (_, _) => run(); menu.Items.Add(m); }
        var p = Settings.Widget(w.WidgetId);
        var monitors = Native.Monitors();
        for (var i = 0; i < monitors.Count && monitors.Count > 1; i++)
        {
            var name = monitors[i].Name;
            Item($"Mover para o monitor {i + 1}", () => { p.Monitor = name; Place(w); });
        }
        Item("Alinhar à esquerda", () => { (p.H, p.X) = (HAlign.Left, 56); Place(w); });
        Item("Centralizar", () => { (p.H, p.X) = (HAlign.Center, 0); Place(w); });
        Item("Alinhar à direita", () => { (p.H, p.X) = (HAlign.Right, 56); Place(w); });
        Item("Alinhar ao topo", () => { (p.V, p.Y) = (VAlign.Top, 52); Place(w); });
        Item("Alinhar à base", () => { (p.V, p.Y) = (VAlign.Bottom, 16); Place(w); });
        Item("Ocultar do desktop", () => { p.Visible = false; w.Dismiss(); });
        menu.IsOpen = true;
    }

    // ---------- relógio e foco ----------
    private void Tick()
    {
        var now = DateTime.Now;
        _clock.Update(Settings, now);
        if (Settings.ThemeMode == "auto" && Looks.IsDark("auto", now) != _dark) ApplyTheme();
        _dock.SetClock(now);
        RefreshDesk(now);
        if (Tasks.Today != _day) { _day = Tasks.Today; Tasks.Refresh(); }
        if (Focus.Tick())
        {
            _tray.Notify("O tempo de foco acabou.");
            _topBar.ShowTab(2);
            _topBar.Expand();
        }
        _topBar.Update();
        _music.Player.Update();
        Reschedule();
    }

    private void OnMedia()
    {
        if (_windows.TryGetValue(AppSettings.Music, out var w) && ShouldShow(AppSettings.Music) != w.IsVisible) ShowWidgets();
        Reschedule();
    }

    /// <summary>Um só temporizador: a cada segundo apenas quando algo na tela conta segundos.</summary>
    public void Reschedule()
    {
        var fast = Settings.ShowSeconds || (Focus.Active && !Focus.Paused && !Focus.Finished) ||
                   (Media.Playing && (_topBar.Expanded || (_windows.TryGetValue(AppSettings.Music, out var m) && m.IsVisible)));
        var wait = fast ? 1000 - DateTime.Now.Millisecond : (60 - DateTime.Now.Second) * 1000 - DateTime.Now.Millisecond;
        _tick.Stop();
        _tick.Interval = TimeSpan.FromMilliseconds(Math.Max(50, wait + 20));
        _tick.Start();
    }

    public void StartFocus(TimeSpan duration) { Focus.Start(duration); FocusChanged(); }
    public void FocusChanged() { _topBar.Update(); Reschedule(); }

    // ---------- preferências ----------
    public void Save()
    {
        try { _settingsFile.Save(Settings); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { _tray?.Notify("Não consegui salvar as preferências. Tente de novo."); }
    }

    /// <summary>Salva e reaplica aparência e visibilidade.</summary>
    public void Apply()
    {
        Motion.UserReduced = Settings.ReduceMotion;
        Motion.Bouncy = Settings.LiquidMotion;
        Settings.Widget(AppSettings.Dock).AlwaysOnTop = Settings.DockMode != "atras";
        Save();
        ApplyTheme();
        _dock.Rebuild();
        ShowWidgets();
        Tick();
        SettingsChanged?.Invoke();
    }

    private void ApplyTheme()
    {
        _dark = Looks.IsDark(Settings.ThemeMode, DateTime.Now);
        var look = Looks.Find(Settings.Look);
        var dark = _dark || Looks.AlwaysDark(look.Id);
        WriteColors(_app.Resources, dark ? look.Dark : look.Light, dark);
        _files?.ApplyMaterial();
        foreach (var (id, window) in _windows)
        {
            var controls = id is AppSettings.Dock or AppSettings.TopBar;
            var useDark = dark || (controls && Settings.DarkControls);
            if (controls) WriteColors(window.Resources, useDark ? look.Dark : look.Light, useDark);
            window.ConfigureGlass(id != AppSettings.Cat && !_capturing && Settings.Acrylic && !Settings.Solid, useDark);
        }
    }

    private void WriteColors(ResourceDictionary r, Palette p, bool dark)
    {
        if (SystemParameters.HighContrast)
        {
            r["GlassBrush"] = r["FrostBrush"] = r["PanelBrush"] = r["SurfaceBrush"] =
                r["FieldBrush"] = r["HoverBrush"] = SystemColors.WindowBrush;
            r["RimBrush"] = r["TextBrush"] = r["Text2Brush"] = r["OutlineBrush"] = SystemColors.WindowTextBrush;
            r["AccentBrush"] = SystemColors.HighlightBrush;
            r["OnAccentBrush"] = SystemColors.HighlightTextBrush;
            return;
        }
        static LinearGradientBrush Gradient(string top, string bottom, double angle)
        {
            var brush = new LinearGradientBrush(Paint(top).Color, Paint(bottom).Color, angle);
            brush.Freeze();
            return brush;
        }
        var glass = Looks.Glass(p, Settings.Solid, false);
        var frost = Looks.Glass(p, Settings.Solid, true);
        r["GlassBrush"] = Gradient(glass.Top, glass.Bottom, 76);
        r["FrostBrush"] = Gradient(frost.Top, frost.Bottom, 76);
        r["RimBrush"] = Settings.Solid ? Paint(p.Outline) : dark
            ? Gradient("#63FFFFFF", "#18FFFFFF", 61)
            : Gradient("#F2FFFFFF", "#66" + p.Accent[^6..], 61);
        r["PanelBrush"] = Paint(Settings.Solid ? "#" + p.Panel[^6..] : p.Panel);
        r["SurfaceBrush"] = Paint(p.Surface);
        r["FieldBrush"] = Paint(p.Field);
        r["HoverBrush"] = Paint(p.Hover);
        r["TextBrush"] = Paint(p.Text);
        r["Text2Brush"] = Paint(p.Text2);
        r["AccentBrush"] = Paint(p.Accent);
        r["OnAccentBrush"] = Paint(p.OnAccent);
        r["OutlineBrush"] = Paint(p.Outline);
    }

    private bool _dark;

    private static SolidColorBrush Paint(string color)
    {
        var brush = new SolidColorBrush((Color)ColorConverter.ConvertFromString(color));
        brush.Freeze();
        return brush;
    }

    // ---------- barra do Windows ----------
    /// <summary>Escondida só com a opção ligada e a dock do Lume na tela.</summary>
    private Task<bool>? _hiding;
    private bool _spaceRequested;
    private bool _disposed;
    private async void SyncTaskbar()
    {
        if (_capturing || _disposed) return;
        if (!_windows.TryGetValue(AppSettings.Dock, out var dock)) return;
        var monitoring = _barCheck.IsEnabled;
        if (monitoring && _spaceRequested != Settings.ReleaseTaskbarSpace)
        {
            WatchBar(false);
            _hiding = null;
            if (!Taskbar.Restore(App.DataFolder))
            {
                _tray?.Notify("Não consegui restaurar a barra. Vou tentar novamente.");
                return;
            }
            monitoring = false;
        }
        var action = TaskbarPolicy.Decide(Settings.HideTaskbar, ShouldShow(AppSettings.Dock), dock.IsVisible,
            monitoring, monitoring && Taskbar.Protected, monitoring && Taskbar.Visible, _trayUntil != 0);
        if (action == BarAction.Restore)
        {
            WatchBar(false);
            _hiding = null;
            Taskbar.Restore(App.DataFolder);
            return;
        }
        // A tela cheia suspende a dock visualmente, sem alternar a barra do Explorer.
        if (_hiding != null) return;
        if (action == BarAction.Monitor) return;
        if (action == BarAction.Rehide && Taskbar.Rehide(App.DataFolder) && !Taskbar.Visible) return;
        WatchBar(true);
        _spaceRequested = Settings.ReleaseTaskbarSpace;
        var attempt = _hiding = Taskbar.Hide(App.DataFolder, _spaceRequested);
        var ok = await attempt;
        if (_hiding != attempt || _disposed) return;
        _hiding = null;
        if (ok)
        {
            if (dock.IsVisible) Place(dock);
        }
        else
        {
            if (_spaceRequested) Settings.ReleaseTaskbarSpace = false;
            else Settings.HideTaskbar = false;
            Apply();
            _tray?.Notify("Não consegui ocultar a barra com segurança. Confira a barra do Windows.");
        }
    }


    private bool _capturing;

    // ---------- dock ----------
    public void AddDock(string target)
    {
        if (Settings.DockItems.Any(x => string.Equals(x.Target, target, StringComparison.OrdinalIgnoreCase))) return;
        var name = DockService.IsLink(target) ? new Uri(target).Host.Replace("www.", "") : Path.GetFileNameWithoutExtension(target.TrimEnd('\\'));
        Settings.DockItems.Add(new DockEntry { Name = name.Length > 0 ? name : target, Target = target });
        Apply();
    }

    public void MoveDock(DockEntry e, int delta)
    {
        var list = Settings.DockItems;
        var i = list.IndexOf(e);
        var j = i + delta;
        if (i < 0 || j < 0 || j >= list.Count) return;
        (list[i], list[j]) = (list[j], list[i]);
        Apply();
    }

    public void RemoveDock(DockEntry e) { Settings.DockItems.Remove(e); Apply(); }

    public void RenameDock(DockEntry e)
    {
        if (Prompt.Ask("Nome do atalho", e.Name) is { Length: > 0 } name) { e.Name = name; Apply(); }
    }

    public void RelocateDock(DockEntry e)
    {
        // DereferenceLinks=false mantém o próprio atalho (.lnk), com o ícone certo.
        var dialog = new OpenFileDialog { Title = "Localizar " + e.Name, DereferenceLinks = false };
        if (dialog.ShowDialog() == true) { e.Target = dialog.FileName; Apply(); }
    }

    // ---------- painel e tarefas ----------
    public void EditTask(TaskItem? item, string? title)
    {
        var editor = new TaskEditor(Tasks, item, title);
        if (editor.ShowDialog() == true && item is null) { _todayVm.NewTitle = ""; _barVm.NewTitle = ""; }
    }

    private FilesWindow? _files;
    internal Window? FilesWindow => _files;
    internal Window? SettingsWindow => _panel;
    public void OpenFiles(string? path = null)
    {
        if (_capturing || _disposed) return;
        if (_files == null)
        {
            _files = new FilesWindow(this);
            _files.Closed += (_, _) => _files = null;
            _files.Start(path);
            path = null;
        }
        _files.Show();
        if (_files.WindowState == WindowState.Minimized) _files.WindowState = WindowState.Normal;
        _files.Activate();
        if (path != null) _files.OpenFolder(path);
    }

    public void OpenPanel(string? section = null)
    {
        if (_panel is null)
        {
            _panel = new PanelWindow(this);
            _panel.Closing += OnPanelClosing;
        }
        _panel.Go(section ?? Settings.LastSection);
        if (!_capturing) _ = Juki.SyncAsync();
        _panel.Show();
        if (_panel.WindowState == WindowState.Minimized) _panel.WindowState = WindowState.Normal;
        _panel.Activate();
    }

    private void OnPanelClosing(object? sender, CancelEventArgs e)
    {
        _panel?.Dispose();
        _panel = null;
        if (!Settings.CloseHintShown)
        {
            Settings.CloseHintShown = true;
            Save();
            _tray?.Notify("Os widgets continuam na área de trabalho. Para sair, use o menu deste ícone.");
        }
    }

    // ---------- eventos do sistema ----------
    private void OnUi(Action a) => _app.Dispatcher.BeginInvoke(a);
    private void OnDisplays(object? s, EventArgs e) => OnUi(() => { _dock.Rebuild(); ShowWidgets(); });
    private void OnPower(object s, PowerModeChangedEventArgs e)
    {
        if (e.Mode == PowerModes.Resume) OnUi(() => { Tick(); Tasks.Refresh(); _ = Juki.SyncAsync(); });
    }
    private void OnTimeChanged(object? s, EventArgs e) => OnUi(() => { TimeZoneInfo.ClearCachedData(); Tick(); Tasks.Refresh(); });
    private void OnNetwork(object? s, NetworkAvailabilityEventArgs e) { if (e.IsAvailable) OnUi(() => _ = Juki.SyncAsync()); }
    private void OnSystemParameter(object? s, PropertyChangedEventArgs e) {
        if (e.PropertyName == nameof(SystemParameters.HighContrast)) OnUi(() => { ApplyTheme(); _dock.Rebuild(); _topBar.Update(); });
        if (e.PropertyName == nameof(SystemParameters.ClientAreaAnimation))
            OnUi(() => { Motion.FinishIfReduced(); _dock.Rebuild(); _topBar.Update(); });
    }
    private void OnJukiChanged() => OnUi(() => { if (Juki.Status == JukiStatus.Synced) Tasks.Refresh(); });

    public async Task SetChatAlerts(bool on)
    {
        Settings.ChatAlerts = on;
        Save();
        if (on) await Alerts.StartAsync(ask: true); else Alerts.Stop();
    }

    // ---------- capturas da compilação ----------
    public List<string> Preview(Action<string, FrameworkElement> shot)
    {
        Settings.FirstRunDone = Settings.CloseHintShown = true;
        _capturing = true;
        foreach (var exe in new[] { "explorer.exe", @"System32\notepad.exe", @"System32\cmd.exe", @"System32\mspaint.exe" })
        {
            var path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), exe);
            if (File.Exists(path)) Settings.DockItems.Add(new DockEntry { Name = Path.GetFileNameWithoutExtension(path), Target = path });
        }
        Tasks.Add("Enviar orçamento (exemplo)", Tasks.Today);
        Tasks.Add("Academia (exemplo)", Tasks.Today, "dias_uteis");
        Tasks.Add("Ler capítulo (exemplo)", Tasks.Today);
        BuildWindows();
        Media.Preview();
        Alerts.Preview();
        ShowWidgets();
        Tick();

        void Take(string name)
        {
            foreach (var w in _windows.Values) w.UpdateLayout();
            _app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
            foreach (var (id, w) in _windows) if (w.Content is FrameworkElement e) shot($"{name}-{id}", e);
        }
        Take("1");
        _dock.Rebuild(); // abrir ou fechar um app remonta a dock
        var report = _dock.LayoutReport().ToList();
        foreach (var w in _windows.Values)
            if (w.Content is FrameworkElement root) Titles(root, root, report);
        _dock.PreviewPointer(4);
        _topBar.Expand();
        Take("2");
        _topBar.ShowTab(4);
        Take("3");
        foreach (var tab in new[] { 5, 6, 7, 3, 2 })
        {
            _topBar.ShowTab(tab);
            Take("ilha-" + tab);
        }
        report.AddRange(PreviewDesk(shot));
        foreach (var section in new[] { "aparencia", "dock", "juki", "avisos" })
        {
            OpenPanel(section);
            _panel!.UpdateLayout();
            _app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
            shot("painel-" + section, (FrameworkElement)_panel.Content);
        }
        var editor = new TaskEditor(Tasks, null, "Exemplo");
        editor.Show();
        editor.UpdateLayout();
        shot("editor", (FrameworkElement)editor.Content);
        editor.Close();
        return report;
    }

    private static void Titles(DependencyObject node, FrameworkElement root, List<string> report)
    {
        if (node is TextBlock t && t.IsVisible && t.Text.EndsWith("(exemplo)", StringComparison.Ordinal))
            report.Add($"tarefa {t.Text}: x={t.TranslatePoint(new Point(), root).X:0.0}");
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(node); i++) Titles(VisualTreeHelper.GetChild(node, i), root, report);
    }

    public void Quit() => _app.Shutdown();

    public void Dispose()
    {
        _disposed = true;
        _catClock.Stop();
        _effects?.Close();
        Clipboard.Dispose();
        _liveStop.Cancel();
        WatchBar(false);
        _tick.Stop(); _sync.Stop(); _fullscreen.Stop();
        if (!_capturing) Taskbar.Stop(App.DataFolder);
        SystemEvents.DisplaySettingsChanged -= OnDisplays;
        SystemEvents.PowerModeChanged -= OnPower;
        SystemEvents.TimeChanged -= OnTimeChanged;
        NetworkChange.NetworkAvailabilityChanged -= OnNetwork;
        SystemParameters.StaticPropertyChanged -= OnSystemParameter;
        Juki.Changed -= OnJukiChanged;
        Alerts.Stop();
        if (_hook != IntPtr.Zero) Native.UnhookWinEvent(_hook);
        foreach (var w in _windows.Values) w.Close();
        _todayVm?.Dispose(); _barVm?.Dispose();
        _tray?.Dispose();
        _store.Dispose();
        _http.Dispose();
    }
}
