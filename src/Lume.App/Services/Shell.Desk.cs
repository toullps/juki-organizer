using System.Runtime.InteropServices;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Views;
using Lume.Desktop.Widgets;

namespace Lume.Desktop.Services;

/// <summary>Widgets soltos, gatinho, visuais e janela central.</summary>
public sealed partial class Shell
{
    private static readonly string[] DeskIds = [.. DeskCard.Catalog.Select(c => c.Id)];
    private DeskFile? _deskFile;
    private DeskData? _desk;
    public DeskData Desk => _desk ??= (_deskFile ??= new DeskFile(App.DataFolder)).Load();
    public event Action? DeskChanged;
    public ClipboardHistory Clipboard { get; } = new();
    internal bool Capturing => _capturing;

    private EffectsWindow? _effects;
    private string _effect = "nenhum";
    private HubWindow? _hub;
    private CatCard? _cat;
    private readonly DispatcherTimer _catClock = new() { Interval = TimeSpan.FromMilliseconds(120) };
    private int _catFrame;

    public void SaveDesk()
    {
        try { (_deskFile ??= new DeskFile(App.DataFolder)).Save(Desk); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { _tray?.Notify("Não consegui salvar os widgets."); }
        DeskChanged?.Invoke();
    }

    private void BuildDesk()
    {
        foreach (var id in DeskIds)
        {
            var card = DeskCard.Create(id, this);
            if (card is CatCard cat) _cat = cat;
            Add(id, card);
            var window = _windows[id];
            card.ContextMenuOpening += (_, e) =>
            {
                if (e.OriginalSource != card && card is not CatCard) return;
                var menu = new System.Windows.Controls.ContextMenu();
                void Item(string text, Action run)
                {
                    var item = new System.Windows.Controls.MenuItem { Header = text };
                    item.Click += (_, _) => run();
                    menu.Items.Add(item);
                }
                Item("Mover os widgets", BeginEdit);
                Item("Galeria de widgets", () => OpenHub("widgets"));
                Item("Tirar da área de trabalho", () => SetVisible(window.WidgetId, false));
                card.ContextMenu = menu;
            };
        }
        _catClock.Tick += (_, _) => MoveCat();
    }

    private string _deskMinute = "";
    private void RefreshDesk(DateTime now)
    {
        var minute = now.ToString("yyyyMMddHHmm") + Settings.Use24Hours;
        if (minute == _deskMinute) return;
        _deskMinute = minute;
        DeskChanged?.Invoke();
    }

    public void FeedCat()
    {
        Desk.CatMeals++;
        if (!Settings.Widget(AppSettings.Cat).Visible) SetVisible(AppSettings.Cat, true);
        _cat?.Purr();
        SaveDesk();
    }

    [StructLayout(LayoutKind.Sequential)] private struct CursorPoint { public int X, Y; }
    [DllImport("user32.dll")] private static extern bool GetCursorPos(out CursorPoint point);

    private void MoveCat()
    {
        if (_cat == null || !_windows.TryGetValue(AppSettings.Cat, out var window) || !window.IsVisible) return;
        _catFrame++;
        var look = 0;
        if (GetCursorPos(out var cursor) && Native.GetWindowRect(window.Handle, out var rect))
        {
            var distance = cursor.X - (rect.Left + rect.Right) / 2;
            look = distance > 60 ? 1 : distance < -60 ? -1 : 0;
            if (Settings.CatMode == "passeia" && !Editing && !Motion.Reduced && Math.Abs(distance) > 90)
                window.MoveToPixels(rect.Left + Math.Sign(distance) * 4, rect.Top);
        }
        _cat.Draw(look, _catFrame % 30 < 2);
    }

    // ---------- visuais ----------
    public void ApplyScene(Scene scene)
    {
        Settings.Scene = scene.Id;
        Settings.Look = scene.Look;
        Settings.ThemeMode = scene.ThemeMode;
        Settings.Effect = scene.Effect;
        if (!_capturing)
        {
            try
            {
                var before = Wallpaper.Current();
                var own = Path.Combine(App.DataFolder, "papeis");
                if (Settings.PreviousWallpaper == null || !before.StartsWith(own, StringComparison.OrdinalIgnoreCase))
                    Settings.PreviousWallpaper = before;
                if (!Wallpaper.Apply(Wallpaper.Render(scene, App.DataFolder))) _tray.Notify("O Windows não deixou trocar o papel de parede.");
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or ExternalException or OutOfMemoryException)
            { _tray.Notify("Não consegui criar o papel de parede."); }
        }
        Apply();
    }

    public void NextScene() => ApplyScene(Scenes.Next(Settings.Scene));

    public void RestoreWallpaper()
    {
        if (Settings.PreviousWallpaper is not { } path) return;
        Wallpaper.Apply(path);
        Settings.PreviousWallpaper = null;
        Settings.Scene = "";
        Settings.Effect = "nenhum";
        Apply();
    }

    /// <summary>Cria, troca ou pausa o efeito conforme o que está na frente.</summary>
    private void SyncEffects()
    {
        if (_disposed || _capturing) return;
        var wanted = Motion.Reduced || _hidden ? "nenhum" : Settings.Effect;
        if (wanted != _effect)
        {
            _effects?.Close();
            _effects = wanted == "nenhum" ? null : new EffectsWindow(wanted);
            _effect = wanted;
        }
        if (_effects == null) return;
        var front = Native.GetForegroundWindow();
        Native.GetWindowThreadProcessId(front, out var pid);
        _effects.Run(Native.IsDesktop(front) || pid == Environment.ProcessId);
    }

    private void SyncDesk()
    {
        if (Settings.Widget(AppSettings.Cat).Visible && !_hidden && !_capturing) _catClock.Start(); else _catClock.Stop();
        SyncEffects();
    }

    public void OpenHub(string page = "inicio")
    {
        if (_disposed) return;
        if (_hub == null)
        {
            _hub = new HubWindow(this);
            _hub.Closed += (_, _) => _hub = null;
        }
        _hub.Go(page);
        _hub.Show();
        if (_hub.WindowState == System.Windows.WindowState.Minimized) _hub.WindowState = System.Windows.WindowState.Normal;
        _hub.Activate();
    }

    /// <summary>Organiza em colunas, à direita, os widgets soltos que estão na área de trabalho.</summary>
    public void LineUp()
    {
        var chosen = DeskIds.Where(id => id != AppSettings.Cat && Settings.Widget(id).Visible && _windows[id].IsVisible).ToList();
        var places = LayoutMath.Columns([.. chosen.Select(id => (_windows[id].CardSize.Width, _windows[id].CardSize.Height))], System.Windows.SystemParameters.WorkArea.Height);
        for (var i = 0; i < chosen.Count; i++)
        {
            var p = Settings.Widget(chosen[i]);
            (p.H, p.V, p.X, p.Y, p.Monitor) = (HAlign.Right, VAlign.Top, places[i].Right, places[i].Top, null);
        }
        Save();
        ShowWidgets();
    }
}
