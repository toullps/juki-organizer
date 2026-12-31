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
        ("dock", "Dock", "\uE737"), ("juki", "Juki", "\uE895"), ("ajustes", "Ajustes", "\uE713"),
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
        Load();
    }

    public void Go(string section)
    {
        if (Sections.All(s => s.Id != section)) section = "aparencia";
        foreach (var (id, _, _) in Sections) ((FrameworkElement)FindName(id)).Visibility = id == section ? Visibility.Visible : Visibility.Collapsed;
        foreach (Button b in Nav.Children) b.FontWeight = (string)b.Tag == section ? FontWeights.Bold : FontWeights.Normal;
        _shell.Settings.LastSection = section;
        _shell.Save();
        _list.Refresh();
    }

    private void Load()
    {
        var s = _shell.Settings;
        (s.RightSide ? Right1 : Left1).IsChecked = true;
        (s.TextScale switch { < 0.95 => S09, < 1.07 => S10, < 1.2 => S115, _ => S13 }).IsChecked = true;
        SolidBox.IsChecked = s.Solid;
        Hours24.IsChecked = s.Use24Hours;
        Seconds.IsChecked = s.ShowSeconds;
        Magnify.IsChecked = s.DockMagnify;
        Autostart.IsChecked = Startup.Enabled;
        LoadWidgets();
        LoadDock();
        LoadJuki();
    }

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
            (AppSettings.Dock, "Dock", "Aparece quando houver atalhos"), (AppSettings.TopBar, "Faixa superior", "Música, Hoje, foco e atalhos"),
        })
        {
            var p = _shell.Settings.Widget(id);
            var actions = new List<(string, Action)> { (p.Visible ? "Ocultar do desktop" : "Adicionar", () => { _shell.SetVisible(id, !p.Visible); Load(); }) };
            if (id is AppSettings.Clock or AppSettings.Today)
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
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException) { JukiStatusText.Text = "Sem conexão. Tente de novo."; }
        finally { LoginButton.IsEnabled = true; }
    }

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
        s.Use24Hours = Hours24.IsChecked == true;
        s.ShowSeconds = Seconds.IsChecked == true;
        s.DockMagnify = Magnify.IsChecked == true;
        _shell.Apply();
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
        _list.Dispose();
    }
}
