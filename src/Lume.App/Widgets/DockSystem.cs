using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shapes;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Views;
using Forms = System.Windows.Forms;
using Network = Windows.Networking.Connectivity;

namespace Lume.Desktop.Widgets;

public sealed partial class DockView
{
    private readonly TextBlock _date = new() { FontSize = 11, HorizontalAlignment = HorizontalAlignment.Center };
    private Slot? _network, _power, _language;
    private nint _lastApp;
    private readonly HashSet<nint> _attention = [];

    [DllImport("user32.dll")] private static extern nint GetKeyboardLayout(uint thread);
    [DllImport("user32.dll")] private static extern bool RegisterShellHookWindow(nint hwnd);
    [DllImport("user32.dll")] private static extern bool DeregisterShellHookWindow(nint hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int RegisterWindowMessage(string name);

    internal void AttachTo(DesktopWindow window)
    {
        window.SourceInitialized += (_, _) =>
        {
            var hwnd = new WindowInteropHelper(window).Handle;
            var source = HwndSource.FromHwnd(hwnd);
            if (source == null) return;
            var message = RegisterWindowMessage("SHELLHOOK");
            // Recurso opcional. A lista de janelas não depende desses avisos.
            try
            {
                if (message == 0 || !RegisterShellHookWindow(hwnd)) return;
            }
            catch (EntryPointNotFoundException) { return; }
            source.AddHook(Receive);
            window.Closing += (_, _) => { source.RemoveHook(Receive); DeregisterShellHookWindow(hwnd); };
            nint Receive(nint h, int msg, nint code, nint target, ref bool handled)
            {
                if (msg == message && target != 0)
                {
                    if (code == 0x8006) _attention.Add(target); // HSHELL_FLASH
                    if (code == 2 || code == 4 || code == 0x8004) _attention.Remove(target);
                }
                return 0;
            }
        };
    }

    internal void ForegroundChanged(nint hwnd)
    {
        if (hwnd == 0 || hwnd == (Window.GetWindow(this) as DesktopWindow)?.Handle) return;
        _lastApp = hwnd;
        _attention.Remove(hwnd);
    }

    private void UpdateIndicators()
    {
        var active = Native.GetForegroundWindow();
        _attention.Remove(active);
        _attention.RemoveWhere(h => !_windows.Any(w => w.Hwnd == h));
        foreach (var slot in _slots)
        {
            if (slot.Dot is not { } dot) continue;
            var windows = WindowsFor(slot);
            dot.Visibility = windows.Count > 0 ? Visibility.Visible : Visibility.Hidden;
            var notify = windows.Any(w => _attention.Contains(w.Hwnd));
            dot.Width = notify ? 19 : windows.Any(w => w.Hwnd == active) ? 13 : windows.Count > 1 ? 8 : 4;
            if (notify && !SystemParameters.HighContrast) dot.Fill = Brushes.DarkOrange;
            else dot.SetResourceReference(Shape.FillProperty, "AccentBrush");
            AutomationProperties.SetHelpText(slot.Button, windows.Count == 0 ? "" :
                $"{windows.Count} janela(s)" + (notify ? ", pedindo atenção" : ""));
        }
    }

    private void AddWindowsCommands(ContextMenu menu)
    {
        Item(menu, "Pesquisar no Windows    Win+S", () => Native.WindowsKey(0x53));
        Item(menu, "Visão de tarefas do Windows    Win+Tab", () => Native.WindowsKey(0x09));
        Item(menu, "Widgets e clima    Win+W", () => Native.WindowsKey(0x57));
        Item(menu, "Mostrar ou restaurar área de trabalho    Win+D", () => Native.WindowsKey(0x44));
        Item(menu, "Menu rápido do Iniciar    Win+X", () => Native.WindowsKey(0x58));
        Item(menu, "Gerenciador de Tarefas", () => Start(System.IO.Path.Combine(Environment.SystemDirectory, "Taskmgr.exe"), ""));
        Item(menu, "Barra de tarefas do Windows", () => Start("ms-settings:taskbar", ""));
        Item(menu, "Configurar dock do Lume", () => _shell.OpenPanel("dock"));
    }

    private void AddSystemControls(DockLayout layout)
    {
        var menu = new ContextMenu { Placement = PlacementMode.Top };
        var tray = PanelSlot("Central do Lume", "\uE70E", 26, DockPage.Controls);
        menu.PlacementTarget = tray.Button;
        tray.Button.ContextMenu = menu;
        Item(menu, _shell.Settings.HideTaskbar ? "Bandeja do Windows por 15 segundos" : "Acessar bandeja do Windows",
            () => Dispatcher.BeginInvoke(new Action(_shell.OpenWindowsTray)));
        Item(menu, "Controles do Windows    Win+A", () => Native.WindowsKey(0x41));
        _clockItem = new MenuItem();
        _clockItem.Click += (_, _) => Native.WindowsKey(0x4E);
        menu.Items.Add(_clockItem);
        Item(menu, "Idioma e teclado    Win+Espaço", () => Native.WindowsKey(0x20));
        Item(menu, "Transmitir para uma tela    Win+K", () => Native.WindowsKey(0x4B));
        Item(menu, "Projetar em outro monitor    Win+P", () => Native.WindowsKey(0x50));
        menu.Items.Add(new Separator());
        AddWindowsCommands(menu);
        if (_shell.Settings.HideTaskbar)
            Item(menu, "Manter a barra do Windows visível", () => { _shell.Settings.HideTaskbar = false; _shell.Apply(); });
        Add(tray);

        _network = _power = _language = null;
        if (layout.Status)
        {
            _language = PanelSlot("Idioma e teclado", "", 33, DockPage.Status, indicator: true);
            _network = PanelSlot("Rede", "", 23, DockPage.Status, indicator: true);
            var network = new ContextMenu();
            Item(network, "Rede e Internet", () => Start("ms-settings:network", ""));
            Item(network, "Bluetooth e dispositivos", () => Start("ms-settings:bluetooth", ""));
            _network.Button.ContextMenu = network;
            if (BatteryText() != "") _power = PanelSlot("Bateria", "", 42, DockPage.Status, indicator: true);
            UpdateStatus();
        }

        var volume = PanelSlot("Som · role para ajustar o volume", "\uE767", 29, DockPage.Audio);
        volume.Button.PreviewMouseWheel += (_, e) =>
        {
            if (e.Delta != 0 && OutputVolume.Read() is { } state)
                OutputVolume.Set(state.Percent + Math.Sign(e.Delta) * 2);
            e.Handled = true;
        };
        volume.Button.PreviewMouseDown += (_, e) =>
        {
            if (e.ChangedButton == MouseButton.Middle) { e.Handled = true; OutputVolume.ToggleMute(); }
        };
        var audio = new ContextMenu();
        Item(audio, "Silenciar ou reativar o som", () => OutputVolume.ToggleMute());
        Item(audio, "Mixer de volume", () => Start("ms-settings:apps-volume", ""));
        Item(audio, "Configurações de som", () => Start("ms-settings:sound", ""));
        volume.Button.ContextMenu = audio;
        Add(volume);

        var clock = PanelSlot("Calendário e avisos", "", 79, DockPage.Calendar, true);
        clock.Button.ContextMenu = menu;
        Add(clock);
        var desktop = Utility("Mostrar ou restaurar área de trabalho", "", 16, () => Native.WindowsKey(0x44));
        var edge = new Border { Width = 2, Height = 22, CornerRadius = new CornerRadius(1) };
        edge.SetResourceReference(Border.BackgroundProperty, "RimBrush");
        desktop.Button.Content = edge;
        Add(desktop);
        SetClock(DateTime.Now);
    }

    private Slot Indicator(double width, string name, Action action)
    {
        var slot = Utility(name, "", width, action);
        slot.Button.Content = new TextBlock { FontSize = 11, FontWeight = FontWeights.SemiBold };
        Add(slot);
        return slot;
    }

    private static string BatteryText()
    {
        var battery = Forms.SystemInformation.PowerStatus;
        return DockLayout.Battery(battery.BatteryLifePercent,
            !battery.BatteryChargeStatus.HasFlag(Forms.BatteryChargeStatus.NoSystemBattery),
            battery.PowerLineStatus == Forms.PowerLineStatus.Online);
    }

    private string[] StatusLines()
    {
        var charge = BatteryText();
        return [NetworkStatus().Name, KeyboardStatus().Name, charge.Length > 0 ? "Bateria · " + charge : ""];
    }

    private static (string Code, string Name) KeyboardStatus()
    {
        var thread = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out _);
        try
        {
            var culture = CultureInfo.GetCultureInfo((int)(GetKeyboardLayout(thread).ToInt64() & 0xffff));
            return (culture.ThreeLetterWindowsLanguageName, "Teclado · " + culture.DisplayName);
        }
        catch (CultureNotFoundException) { return ("ABC", "Teclado"); }
    }

    private void UpdateStatus()
    {
        if (_language == null || _network == null) return;
        (((TextBlock)_language.Button.Content).Text, _language.Name) = KeyboardStatus();
        if (_power != null)
        {
            var text = BatteryText();
            ((TextBlock)_power.Button.Content).Text = text;
            _power.Name = "Bateria " + text;
            AutomationProperties.SetName(_power.Button, _power.Name);
        }
        var symbol = (TextBlock)_network.Button.Content;
        symbol.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
        symbol.FontSize = 14;
        (symbol.Text, _network.Name) = NetworkStatus();
        AutomationProperties.SetName(_network.Button, _network.Name);
        AutomationProperties.SetName(_language.Button, _language.Name);
    }

    private static (string Glyph, string Name) NetworkStatus()
    {
        try
        {
            var connection = Network.NetworkInformation.GetInternetConnectionProfile();
            var online = connection?.GetNetworkConnectivityLevel() == Network.NetworkConnectivityLevel.InternetAccess;
            var wireless = connection?.IsWlanConnectionProfile == true;
            return (!online ? "\uE774" : wireless ? "\uE701" : "\uE839",
                !online ? "Sem acesso à internet" : wireless ? "Wi-Fi conectado" : "Rede conectada");
        }
        catch (Exception e) when (e is COMException or UnauthorizedAccessException or InvalidOperationException)
        {
            return ("\uE774", "Rede indisponível");
        }
    }
}

