using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;

namespace Lume.Desktop.Widgets;

/// <summary>Faixa do topo: recolhida é uma pílula; abre ao pousar o mouse e fecha ao sair.</summary>
public partial class TopBar : UserControl
{
    private Shell _shell = null!;
    private readonly DispatcherTimer _open = new() { Interval = TimeSpan.FromMilliseconds(150) };
    private readonly DispatcherTimer _close = new() { Interval = TimeSpan.FromMilliseconds(450) };
    public bool Expanded { get; private set; }

    public TopBar() => InitializeComponent();

    public void Attach(Shell shell)
    {
        _shell = shell;
        _open.Tick += (_, _) => { _open.Stop(); Expand(); };
        _close.Tick += (_, _) =>
        {
            _close.Stop();
            // não recolhe durante uso por teclado ou com menu aberto
            if (!IsMouseOver && !IsKeyboardFocusWithin && Mouse.Captured is null) Collapse();
        };
        MouseEnter += (_, _) => { _close.Stop(); if (!Expanded) _open.Start(); };
        MouseLeave += (_, _) => { _open.Stop(); _close.Start(); };
        Pill.MouseLeftButtonUp += (_, _) => Expand();
        PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) { Collapse(); e.Handled = true; } };
        Player.Attach(shell.Media);
        shell.Media.Changed += Update;
        shell.Alerts.Changed += ShowAlerts;
        shell.Alerts.Changed += Flash;
        _flashOff.Tick += (_, _) => { _flashOff.Stop(); _flash = null; Update(); };
        ShowAlerts();
        Update();
    }

    private readonly DispatcherTimer _flashOff = new() { Interval = TimeSpan.FromSeconds(6) };
    private DateTimeOffset _seen = DateTimeOffset.Now;
    private string? _flash;

    /// <summary>Aviso novo: a faixa recolhida mostra só o app e quem chamou, sem o texto.</summary>
    private void Flash()
    {
        if (_shell.Alerts.Recent.FirstOrDefault() is not { } a || a.At <= _seen) return;
        _seen = a.At;
        _flash = a.App + " · " + a.Title;
        _flashOff.Stop();
        _flashOff.Start();
        Update();
    }

    private Size _pill = new(160, 36);

    public void Expand()
    {
        var opening = !Expanded;
        Expanded = true;
        if (opening && Pill.Visibility == Visibility.Visible && Pill.ActualWidth > 0) _pill = new Size(Pill.ActualWidth, Pill.ActualHeight);
        Panel.Visibility = Visibility.Visible;
        Pill.Visibility = Visibility.Collapsed;
        Update();
        if (opening)
        {
            Panel.UpdateLayout();
            Motion.Morph(Panel, _pill, true, () => { });
        }
        _shell.Reschedule();
    }

    public void Collapse()
    {
        if (!Expanded) return;
        Expanded = false;
        Motion.Morph(Panel, _pill, false, () =>
        {
            if (Expanded) return;
            Panel.Visibility = Visibility.Collapsed;
            Pill.Visibility = Visibility.Visible;
        });
        Update();
    }

    private void ShowAlerts()
    {
        var a = _shell.Alerts;
        AlertsState.Text = a.State;
        AlertList.Children.Clear();
        foreach (var n in a.Recent)
        {
            var box = new StackPanel { Margin = new Thickness(4, 0, 4, 8) };
            box.Children.Add(new TextBlock { Text = n.App + " · " + n.Title, FontWeight = FontWeights.SemiBold, FontSize = 13, TextTrimming = TextTrimming.CharacterEllipsis });
            box.Children.Add(new TextBlock { Text = n.Body, FontSize = 12, TextWrapping = TextWrapping.Wrap, MaxHeight = 34, TextTrimming = TextTrimming.CharacterEllipsis });
            AlertList.Children.Add(box);
        }
    }

    private static string Time(TimeSpan t) => t.TotalHours >= 1 ? t.ToString(@"h\:mm\:ss") : t.ToString(@"m\:ss");

    public void Update()
    {
        if (_shell is null) return;
        var m = _shell.Media;
        var f = _shell.Focus;
        var glyph = m.Playing ? "\uE769" : "\uE768";

        // Recolhida: o foco tem prioridade, a música continua acessível pelo botão.
        PillText.Text = _flash is not null ? _flash : f.Active ? (f.Finished ? "Tempo!" : "Foco " + Time(f.Remaining)) : m.HasMedia ? m.Title : "";
        PillText.Visibility = PillText.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
        PillCover.Source = m.Cover;
        PillCover.Visibility = m.HasMedia && m.Cover is not null ? Visibility.Visible : Visibility.Collapsed;
        PillToggle.Content = glyph;
        PillToggle.Visibility = m.HasMedia && m.CanToggle ? Visibility.Visible : Visibility.Collapsed;

        Player.Update();

        FocusTime.Text = f.Active ? Time(f.Remaining) : "–:––";
        FocusStatus.Text = f.Finished ? "Acabou o tempo. Continue com +5 min ou encerre." : f.Paused ? "Pausado" : f.Active ? "Focando" : "Escolha quantos minutos.";
        FocusControls.Visibility = f.Active ? Visibility.Visible : Visibility.Collapsed;
        FocusPause.Content = f.Paused ? "Retomar" : "Pausar";
    }

    private void Tab(object sender, RoutedEventArgs e) => ShowTab(int.Parse((string)((Button)sender).Tag));
    public void ShowTab(int index)
    {
        var pages = new FrameworkElement[] { MusicPage, TasksPage, FocusPage, MorePage, AlertsPage };
        for (var i = 0; i < pages.Length; i++)
        {
            if (i == index && pages[i].Visibility != Visibility.Visible) Motion.Appear(pages[i], 6);
            pages[i].Visibility = i == index ? Visibility.Visible : Visibility.Collapsed;
        }
    }

    private void Toggle(object sender, RoutedEventArgs e) { _shell.Media.Toggle(); e.Handled = true; }
    private void OpenDiscord(object sender, RoutedEventArgs e) { Collapse(); DiscordLink.Open(); }
    private void AlertSettings(object sender, RoutedEventArgs e) { Collapse(); _shell.OpenPanel("avisos"); }
    private void StartFocus(object sender, RoutedEventArgs e) => _shell.StartFocus(TimeSpan.FromMinutes(int.Parse((string)((Button)sender).Tag)));
    private void PauseFocus(object sender, RoutedEventArgs e) { if (_shell.Focus.Paused) _shell.Focus.Resume(); else _shell.Focus.Pause(); _shell.FocusChanged(); }
    private void AddFocus(object sender, RoutedEventArgs e) { _shell.Focus.Add(TimeSpan.FromMinutes(5)); _shell.FocusChanged(); }
    private void StopFocus(object sender, RoutedEventArgs e) { _shell.Focus.Stop(); _shell.FocusChanged(); }
    private void EditLayout(object sender, RoutedEventArgs e) { Collapse(); _shell.BeginEdit(); }
    private void HideWidgets(object sender, RoutedEventArgs e) { Collapse(); _shell.ToggleWidgets(); }
    private void Settings(object sender, RoutedEventArgs e) { Collapse(); _shell.OpenPanel(); }
    private void OpenJuki(object sender, RoutedEventArgs e) => Process.Start(new ProcessStartInfo(Branding.JukiSite) { UseShellExecute = true })?.Dispose();
}
