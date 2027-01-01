using System.Diagnostics;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using Lume.Core;
using Lume.Desktop.Services;
using Lume.Desktop.ViewModels;
using Microsoft.Win32;

namespace Lume.Desktop.Views;

public partial class PanelWindow : Window, IDisposable
{
    private readonly Shell _shell;
    private readonly TodayViewModel _list;
    private static readonly (string Id, string Name, string Glyph)[] Sections =
    [
        ("aparencia", "Aparência", "\uE790"), ("widgets", "Widgets", "\uE71D"), ("tarefas", "Tarefas", "\uE9D5"),
        ("dock", "Dock", "\uE737"), ("juki", "Juki", "\uE895"), ("avisos", "Avisos", "\uEA8F"), ("ajustes", "Ajustes", "\uE713"),
    ];

    public PanelWindow(Shell shell)
    {
        InitializeComponent();
        _shell = shell;
        Title = Branding.FullName;
        var area = SystemParameters.WorkArea;
        Width = Math.Min(980, area.Width - 40);
        Height = Math.Min(680, area.Height - 40);
        _list = new TodayViewModel(shell.Tasks, compact: false) { EditRequested = shell.EditTask };
        FullList.DataContext = _list;
        foreach (var (id, name, glyph) in Sections)
        {
            var row = new StackPanel { Orientation = Orientation.Horizontal };
            var icon = new TextBlock { Text = glyph, Width = 22, VerticalAlignment = VerticalAlignment.Center };
            icon.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
            row.Children.Add(icon);
            row.Children.Add(new TextBlock { Text = name, Margin = new Thickness(10, 0, 0, 0) });
            var button = new Button { Content = row, Tag = id, HorizontalContentAlignment = HorizontalAlignment.Left, ToolTip = name, Margin = new Thickness(0, 2, 0, 2) };
            System.Windows.Automation.AutomationProperties.SetName(button, name);
            button.Click += (_, _) => Go(id);
            Nav.Children.Add(button);
        }
        SizeChanged += (_, _) =>
        {
            var narrow = ActualWidth < 760;
            NavColumn.Width = new GridLength(narrow ? 64 : 196);
            foreach (Button b in Nav.Children) ((StackPanel)b.Content).Children[1].Visibility = narrow ? Visibility.Collapsed : Visibility.Visible;
        };
        _shell.SettingsChanged += Load;
        _shell.Juki.Changed += OnJuki;
        _shell.Alerts.Changed += OnAlerts;
        Load();
    }

    private void LoadLooks()
    {
        LookList.Children.Clear();
        foreach (var look in Lume.Core.Looks.All)
        {
            var id = look.Id;
            var swatch = new System.Windows.Shapes.Ellipse
            {
                Width = 14, Height = 14, Margin = new Thickness(0, 0, 6, 0),
                Fill = new System.Windows.Media.SolidColorBrush((System.Windows.Media.Color)System.Windows.Media.ColorConverter.ConvertFromString((Looks.IsDark(_shell.Settings.ThemeMode, DateTime.Now) ? look.Dark : look.Light).Accent)),
            };
            var row = new StackPanel { Orientation = Orientation.Horizontal };
            row.Children.Add(swatch);
            row.Children.Add(new TextBlock { Text = look.Name });
            var choice = new RadioButton { Content = row, GroupName = "look", IsChecked = Lume.Core.Looks.Find(_shell.Settings.Look).Id == id, Margin = new Thickness(0, 0, 12, 6) };
            System.Windows.Automation.AutomationProperties.SetName(choice, look.Name);
            choice.Click += (_, _) => { _shell.Settings.Look = id; _shell.Apply(); };
            LookList.Children.Add(choice);
        }
    }

    private void ModeClick(object sender, RoutedEventArgs e)
    {
        _shell.Settings.ThemeMode = (string)((RadioButton)sender).Tag;
        _shell.Apply();
    }

    public void Go(string section)
    {
        if (Sections.All(s => s.Id != section)) section = "aparencia";
        foreach (var (id, _, _) in Sections)
        {
            var page = (FrameworkElement)FindName(id);
            if (id == section && page.Visibility != Visibility.Visible) Interop.Motion.Appear(page, 8);
            page.Visibility = id == section ? Visibility.Visible : Visibility.Collapsed;
        }
        foreach (Button b in Nav.Children) b.FontWeight = (string)b.Tag == section ? FontWeights.Bold : FontWeights.Normal;
        _shell.Settings.LastSection = section;
        _shell.Save();
        _list.Refresh();
    }

    private void Load()
    {
        var s = _shell.Settings;
        (s.RightSide ? Right1 : Left1).IsChecked = true;
        LoadLooks();
        (s.ThemeMode switch { "escuro" => TEscuro, "auto" => TAuto, _ => TClaro }).IsChecked = true;
        LiquidBox.IsChecked = s.LiquidMotion;
        TaskbarBox.IsChecked = s.HideTaskbar;
        SpaceBox.IsChecked = s.ReleaseTaskbarSpace;
        (s.TextScale switch { < 0.95 => S09, < 1.07 => S10, < 1.2 => S115, _ => S13 }).IsChecked = true;
        SolidBox.IsChecked = s.Solid;
        GlassBox.IsChecked = s.Acrylic;
        GlassBox.IsEnabled = !s.Solid && !SystemParameters.HighContrast;
        DarkControlsBox.IsChecked = s.DarkControls;
        Hours24.IsChecked = s.Use24Hours;
        Seconds.IsChecked = s.ShowSeconds;
        Magnify.IsChecked = s.DockMagnify;
        Autostart.IsChecked = Startup.Enabled;
        DefaultFilesBox.IsChecked = s.DefaultFiles;
        LoadWidgets();
        LoadDock();
        ReduceBox.IsChecked = s.ReduceMotion;
        (s.DockSize switch { 0 => D0, 2 => D2, _ => D1 }).IsChecked = true;
        (s.DockMode switch { "visivel" => M1, "recolher" => M2, _ => M0 }).IsChecked = true;
        RunningBox.IsChecked = s.DockRunning;
        SystemBox.IsChecked = s.DockSystem;
        AlertsBox.IsChecked = s.ChatAlerts;
        OnAlerts();
        LoadJuki();
    }

    private void OnAlerts() => AlertsText.Text = string.Join("\n\n",
        _shell.Alerts.Recent.Select(a => $"{a.App} · {a.Title}\n{a.Body}").Prepend(_shell.Alerts.State));

    private static DockPanel Row(string title, string subtitle, params (string Text, Action Run)[] actions)
    {
        var row = new DockPanel { Margin = new Thickness(0, 5, 0, 5) };
        var buttons = new StackPanel { Orientation = Orientation.Horizontal };
        DockPanel.SetDock(buttons, Dock.Right);
        foreach (var (text, run) in actions)
        {
            var b = new Button { Content = text };
            System.Windows.Automation.AutomationProperties.SetName(b, $"{text}: {title}");
            b.Click += (_, _) => run();
            buttons.Children.Add(b);
        }
        row.Children.Add(buttons);
        var texts = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        texts.Children.Add(new TextBlock { Text = title, TextTrimming = TextTrimming.CharacterEllipsis });
        var sub = new TextBlock { Text = subtitle, FontSize = 12, TextTrimming = TextTrimming.CharacterEllipsis };
        sub.SetResourceReference(TextBlock.ForegroundProperty, "Text2Brush");
        texts.Children.Add(sub);
        row.Children.Add(texts);
        return row;
    }

    private void LoadWidgets()
    {
        WidgetList.Children.Clear();
        foreach (var (id, name, about) in new[]
        {
            (AppSettings.Clock, "Relógio", "Hora grande e data"), (AppSettings.Today, "Hoje", "Até três tarefas e captura rápida"),
            (AppSettings.Music, "Música", "Aparece quando há uma faixa num player"), (AppSettings.Dock, "Dock", "Iniciar, apps, lixeira, volume e relógio"), (AppSettings.TopBar, "Faixa superior", "Música, Hoje, foco e atalhos"),
        })
        {
            var p = _shell.Settings.Widget(id);
            var actions = new List<(string, Action)> { (p.Visible ? "Ocultar do desktop" : "Adicionar", () => { _shell.SetVisible(id, !p.Visible); Load(); }) };
            if (id is AppSettings.Clock or AppSettings.Today or AppSettings.Music)
                actions.Insert(0, (p.AlwaysOnTop ? "Sempre visível: sim" : "Sempre visível: não", () => { p.AlwaysOnTop = !p.AlwaysOnTop; _shell.Apply(); }));
            WidgetList.Children.Add(Row(name, $"{about} · {(p.Visible ? "no desktop" : "oculto")}", [.. actions]));
        }
    }

    private void LoadDock()
    {
        DockList.Children.Clear();
        foreach (var e in _shell.Settings.DockItems.ToList())
        {
            var actions = new List<(string, Action)>
            {
                ("↑", () => _shell.MoveDock(e, -1)), ("↓", () => _shell.MoveDock(e, 1)), ("Renomear", () => _shell.RenameDock(e)),
            };
            if (!DockService.Exists(e)) actions.Add(("Localizar", () => _shell.RelocateDock(e)));
            actions.Add(("Desafixar", () => _shell.RemoveDock(e)));
            DockList.Children.Add(Row(e.Name, DockService.Exists(e) ? e.Target : "Destino não encontrado", [.. actions]));
        }
    }

    private void OnJuki() => Dispatcher.BeginInvoke(LoadJuki);

    private void LoadJuki()
    {
        var j = _shell.Juki;
        var needsForm = !j.Connected || j.Status == JukiStatus.NeedsLogin;
        LoginForm.Visibility = needsForm ? Visibility.Visible : Visibility.Collapsed;
        Connected.Visibility = j.Connected ? Visibility.Visible : Visibility.Collapsed;
        if (needsForm && Email.Text.Length == 0) Email.Text = j.Email ?? "";
        JukiStatusText.Text = !j.Connected
            ? (j.Message ?? "Entre com a mesma conta do site para ver e criar suas tarefas aqui.")
            : j.Email + " · " + (j.Status switch
            {
                JukiStatus.Synced => "sincronizado",
                JukiStatus.Syncing => "sincronizando…",
                _ => j.Message ?? "aguardando conexão",
            });
        if (j.Connected)
        {
            var pending = j.PendingCount;
            JukiStatusText.Text += "\nÚltima sincronização: " + (j.LastSync is { } at ? at.ToString("dd/MM HH:mm") : "ainda não houve") +
                (pending > 0 ? $"\nMudanças esperando envio: {pending}" : "") +
                (_shell.JukiLiveOn ? "\nAtualização em tempo real ligada." : "\nSem aviso em tempo real: o Lume confere a cada minuto.");
        }
        NoticeArea.Visibility = j.Notice is null ? Visibility.Collapsed : Visibility.Visible;
        NoticeText.Text = j.Notice ?? "";
    }

    private async void Login(object sender, RoutedEventArgs e)
    {
        if (Email.Text.Trim().Length == 0 || Password.Password.Length == 0) { JukiStatusText.Text = "Preencha e-mail e senha."; return; }
        LoginButton.IsEnabled = false;
        try
        {
            await _shell.Juki.SignInAsync(Email.Text, Password.Password);
            Password.Clear();
            _shell.Tasks.Refresh();
        }
        catch (JukiException ex) { JukiStatusText.Text = ex.Message; }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            var reason = ConnectionProblem.Describe(ex);
            JukiStatusText.Text = $"Sem conexão: {reason}. Tente de novo.";
        }
        finally { LoginButton.IsEnabled = true; }
    }

    private void DockClick(object sender, RoutedEventArgs e)
    {
        var s = _shell.Settings;
        s.DockSize = D0.IsChecked == true ? 0 : D2.IsChecked == true ? 2 : 1;
        s.DockMode = M1.IsChecked == true ? "visivel" : M2.IsChecked == true ? "recolher" : "atras";
        s.DockRunning = RunningBox.IsChecked == true;
        s.DockSystem = SystemBox.IsChecked == true;
        s.HideTaskbar = TaskbarBox.IsChecked == true;
        s.ReleaseTaskbarSpace = SpaceBox.IsChecked == true;
        _shell.Apply();
    }

    private async void AlertsClick(object sender, RoutedEventArgs e) => await _shell.SetChatAlerts(AlertsBox.IsChecked == true);
    private void DiscordClick(object sender, RoutedEventArgs e) => DiscordLink.Open();
    private void DismissNotice(object sender, RoutedEventArgs e) => _shell.Juki.DismissNotice();
    private void CopyDiagnostics(object sender, RoutedEventArgs e) => Clipboard.SetText(_shell.Media.Diagnose());

    private async void SyncNow(object sender, RoutedEventArgs e) => await _shell.Juki.SyncAsync();

    private void Logout(object sender, RoutedEventArgs e)
    {
        var answer = MessageBox.Show(
            "Desconectar apaga deste PC a cópia das tarefas do Juki e qualquer mudança que ainda não foi enviada. Nada é apagado no Juki. Continuar?",
            Branding.AppName, MessageBoxButton.YesNo);
        if (answer != MessageBoxResult.Yes) return;
        _shell.Juki.SignOut();
        _shell.Tasks.Refresh();
    }

    private void OpenSite(object sender, RoutedEventArgs e) => Process.Start(new ProcessStartInfo(Branding.JukiSite) { UseShellExecute = true })?.Dispose();
    private void OpenData(object sender, RoutedEventArgs e) => Process.Start(new ProcessStartInfo(_shell.DataFolder) { UseShellExecute = true })?.Dispose();
    private void RecoverClick(object sender, RoutedEventArgs e) => _shell.Recover();
    private void EditClick(object sender, RoutedEventArgs e) { WindowState = WindowState.Minimized; _shell.BeginEdit(); }
    private void DefaultFilesClick(object sender, RoutedEventArgs e)
    {
        var wanted = DefaultFilesBox.IsChecked == true;
        if (DefaultFiles.Apply(wanted, _shell.DataFolder)) _shell.Settings.DefaultFiles = wanted;
        else MessageBox.Show(this, "O Windows não deixou alterar essa opção.", "Lume");
        _shell.Save();
        DefaultFilesBox.IsChecked = _shell.Settings.DefaultFiles;
    }

    private void HubClick(object sender, RoutedEventArgs e) => _shell.OpenHub("widgets");
    private void AutostartClick(object sender, RoutedEventArgs e) => Startup.Enabled = Autostart.IsChecked == true;
    private void FilterClick(object sender, RoutedEventArgs e) => _list.Filter = Enum.Parse<ListFilter>((string)((Button)sender).Tag);

    private void SideClick(object sender, RoutedEventArgs e) { _shell.Settings.ChooseSide(Right1.IsChecked == true); _shell.Apply(); }
    private void ScaleClick(object sender, RoutedEventArgs e)
    {
        _shell.Settings.TextScale = double.Parse((string)((RadioButton)sender).Tag, CultureInfo.InvariantCulture);
        _shell.Apply();
    }
    private void OptionClick(object sender, RoutedEventArgs e)
    {
        var s = _shell.Settings;
        s.Solid = SolidBox.IsChecked == true;
        s.Acrylic = GlassBox.IsChecked == true;
        s.DarkControls = DarkControlsBox.IsChecked == true;
        s.Use24Hours = Hours24.IsChecked == true;
        s.ShowSeconds = Seconds.IsChecked == true;
        s.DockMagnify = Magnify.IsChecked == true;
        s.ReduceMotion = ReduceBox.IsChecked == true;
        s.LiquidMotion = LiquidBox.IsChecked == true;
        _shell.Apply();
    }

    private void OpenFiles(object sender, RoutedEventArgs e) => _shell.OpenFiles();

    private void WindowsPins(object sender, RoutedEventArgs e)
    {
        // Não interpretar Taskband nem reescrever os atalhos do Explorer.
        var root = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            @"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar");
        if (!Directory.Exists(root))
        {
            MessageBox.Show(this, "O Windows não disponibilizou a pasta de atalhos clássicos. Use Adicionar aplicativo ou fixe um app aberto.", "Lume");
            return;
        }
        var dialog = new OpenFileDialog
        {
            Title = "Escolha os atalhos clássicos que também quer na dock", InitialDirectory = root,
            Multiselect = true, DereferenceLinks = false, Filter = "Atalhos|*.lnk;*.url"
        };
        if (dialog.ShowDialog(this) != true) return;
        foreach (var path in dialog.FileNames)
        {
            var exe = DockService.CachedExecutable(path);
            if (exe != null && _shell.Settings.DockItems.Any(d =>
                StringComparer.OrdinalIgnoreCase.Equals(exe, DockService.CachedExecutable(d.Target)))) continue;
            _shell.AddDock(path);
        }
    }

    private void AddApp(object sender, RoutedEventArgs e)
    {
        // Começa no menu Iniciar, onde estão os atalhos dos programas instalados.
        var dialog = new OpenFileDialog
        {
            Title = "Escolha um programa ou atalho", Multiselect = true, DereferenceLinks = false,
            InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu),
            Filter = "Programas e atalhos|*.lnk;*.exe;*.url|Todos os arquivos|*.*",
        };
        if (dialog.ShowDialog(this) == true) foreach (var f in dialog.FileNames) _shell.AddDock(f);
    }

    private void AddFolder(object sender, RoutedEventArgs e)
    {
        var dialog = new OpenFolderDialog { Title = "Escolha uma pasta" };
        if (dialog.ShowDialog(this) == true) _shell.AddDock(dialog.FolderName);
    }

    private void AddLink(object sender, RoutedEventArgs e)
    {
        var url = Prompt.Ask("Endereço do link", "https://");
        if (url is null) return;
        if (DockService.IsLink(url) && url.Length > 8) _shell.AddDock(url);
        else MessageBox.Show("Use um endereço que comece com http:// ou https://.", Branding.AppName);
    }

    public void Dispose()
    {
        _shell.SettingsChanged -= Load;
        _shell.Juki.Changed -= OnJuki;
        _shell.Alerts.Changed -= OnAlerts;
        _list.Dispose();
    }
}
