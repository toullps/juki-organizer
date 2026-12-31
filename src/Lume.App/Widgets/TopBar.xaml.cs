using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Services;

namespace Lume.Desktop.Widgets;

/// <summary>Faixa do topo: recolhida é uma pílula; abre ao pousar o mouse e fecha ao sair.</summary>
public partial class TopBar : UserControl
{
    private Shell _shell = null!;
    private readonly DispatcherTimer _open = new() { Interval = TimeSpan.FromMilliseconds(150) };
    private readonly DispatcherTimer _close = new() { Interval = TimeSpan.FromMilliseconds(450) };
    public bool Expanded => Panel.Visibility == Visibility.Visible;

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
        shell.Media.Changed += Update;
        Update();
    }

    public void Expand()
    {
        Panel.Visibility = Visibility.Visible;
        Pill.Visibility = Visibility.Collapsed;
        Update();
        _shell.Reschedule();
    }

    public void Collapse()
    {
        Panel.Visibility = Visibility.Collapsed;
        Pill.Visibility = Visibility.Visible;
        Update();
    }

    private static string Time(TimeSpan t) => t.TotalHours >= 1 ? t.ToString(@"h\:mm\:ss") : t.ToString(@"m\:ss");

    public void Update()
    {
        if (_shell is null) return;
        var m = _shell.Media;
        var f = _shell.Focus;
        var glyph = m.Playing ? "\uE769" : "\uE768";

        // Recolhida: o foco tem prioridade, a música continua acessível pelo botão.
        PillText.Text = f.Active ? (f.Finished ? "Tempo!" : "Foco " + Time(f.Remaining)) : m.HasMedia ? m.Title : "";
        PillText.Visibility = PillText.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
        PillCover.Source = m.Cover;
        PillCover.Visibility = m.HasMedia && m.Cover is not null ? Visibility.Visible : Visibility.Collapsed;
        PillToggle.Content = glyph;
        PillToggle.Visibility = m.HasMedia && m.CanToggle ? Visibility.Visible : Visibility.Collapsed;

        NoMedia.Visibility = m.HasMedia ? Visibility.Collapsed : Visibility.Visible;
        MediaArea.Visibility = m.HasMedia ? Visibility.Visible : Visibility.Collapsed;
        Cover.Source = m.Cover;
        SongTitle.Text = m.Title;
        SongArtist.Text = m.Artist;
        Play.Content = glyph;
        Play.IsEnabled = m.CanToggle;
        Prev.IsEnabled = m.CanPrevious;
        Next.IsEnabled = m.CanNext;
        Progress.Value = m.Duration > TimeSpan.Zero ? m.Position / m.Duration : 0;
        Elapsed.Text = Time(m.Position);
        Total.Text = Time(m.Duration);
        SourceButton.Content = "Fonte: " + m.Source + (m.Sources > 1 ? " (trocar)" : "");
        SourceButton.IsEnabled = m.Sources > 1;

        FocusTime.Text = f.Active ? Time(f.Remaining) : "–:––";
        FocusStatus.Text = f.Finished ? "Acabou o tempo. Continue com +5 min ou encerre." : f.Paused ? "Pausado" : f.Active ? "Focando" : "Escolha quantos minutos.";
        FocusControls.Visibility = f.Active ? Visibility.Visible : Visibility.Collapsed;
        FocusPause.Content = f.Paused ? "Retomar" : "Pausar";
    }

    private void Tab(object sender, RoutedEventArgs e) => ShowTab(int.Parse((string)((Button)sender).Tag));
    public void ShowTab(int index)
    {
        var pages = new FrameworkElement[] { MusicPage, TasksPage, FocusPage, MorePage };
        for (var i = 0; i < pages.Length; i++) pages[i].Visibility = i == index ? Visibility.Visible : Visibility.Collapsed;
    }

    private void Toggle(object sender, RoutedEventArgs e) { _shell.Media.Toggle(); e.Handled = true; }
    private void Previous(object sender, RoutedEventArgs e) => _shell.Media.Previous();
    private void NextTrack(object sender, RoutedEventArgs e) => _shell.Media.Next();
    private void ChangeSource(object sender, RoutedEventArgs e) => _shell.Media.NextSource();
    private void StartFocus(object sender, RoutedEventArgs e) => _shell.StartFocus(TimeSpan.FromMinutes(int.Parse((string)((Button)sender).Tag)));
    private void PauseFocus(object sender, RoutedEventArgs e) { if (_shell.Focus.Paused) _shell.Focus.Resume(); else _shell.Focus.Pause(); _shell.FocusChanged(); }
    private void AddFocus(object sender, RoutedEventArgs e) { _shell.Focus.Add(TimeSpan.FromMinutes(5)); _shell.FocusChanged(); }
    private void StopFocus(object sender, RoutedEventArgs e) { _shell.Focus.Stop(); _shell.FocusChanged(); }
    private void EditLayout(object sender, RoutedEventArgs e) { Collapse(); _shell.BeginEdit(); }
    private void HideWidgets(object sender, RoutedEventArgs e) { Collapse(); _shell.ToggleWidgets(); }
    private void Settings(object sender, RoutedEventArgs e) { Collapse(); _shell.OpenPanel(); }
    private void OpenJuki(object sender, RoutedEventArgs e) => Process.Start(new ProcessStartInfo(Branding.JukiSite) { UseShellExecute = true })?.Dispose();
}
