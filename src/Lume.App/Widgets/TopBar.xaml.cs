using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;

namespace Lume.Desktop.Widgets;

/// <summary>Faixa do topo: recolhida é uma pílula; abre ao pousar o mouse e fecha ao sair.</summary>
public partial class TopBar : UserControl
{
    private Shell _shell = null!;
    private readonly DispatcherTimer _open = new() { Interval = TimeSpan.FromMilliseconds(115) };
    private readonly DispatcherTimer _close = new() { Interval = TimeSpan.FromMilliseconds(330) };
    public bool Expanded { get; private set; }
    internal Border Surface => Panel.Visibility == Visibility.Visible ? Panel : Pill;

    private int _tab = -1, _summaryTab = 3;
    private bool _movingBars;
    private ImageSource? _cover;
    private bool _washEnabled;
    public TopBar()
    {
        InitializeComponent();
        foreach (var h in new[] { 5, 10, 7, 4 })
        {
            var bar = new Border { Width = 2, Height = h, Margin = new Thickness(1,0,1,0),
                CornerRadius = new CornerRadius(1), VerticalAlignment = VerticalAlignment.Center,
                RenderTransformOrigin = new Point(0.5, 0.5), RenderTransform = new ScaleTransform() };
            bar.SetResourceReference(BackgroundProperty, "AccentBrush");
            Wave.Children.Add(bar);
        }
        IsVisibleChanged += (_, _) =>
        {
            if (!IsVisible) { _open.Stop(); _close.Stop(); }
            Update();
        };
    }

    public void Attach(Shell shell)
    {
        _shell = shell;
        _open.Tick += (_, _) => { _open.Stop(); Expand(); };
        _close.Tick += (_, _) =>
        {
            _close.Stop();
            // não recolhe durante uso por teclado ou com menu aberto
            if (IsMouseOver) return;
            if (Environment.TickCount64 - _dragging < 600) { _close.Start(); return; }
            if (Mouse.Captured != null) { _close.Start(); return; }
            if (!IsKeyboardFocusWithin || InputManager.Current.MostRecentInputDevice is not KeyboardDevice) Collapse();
        };
        LostKeyboardFocus += (_, _) => { if (Expanded && !IsMouseOver) _close.Start(); };
        MouseEnter += (_, _) => { _close.Stop(); if (!Expanded && Panel.Visibility != Visibility.Visible) _open.Start(); };
        MouseLeave += (_, _) => { _open.Stop(); _close.Start(); };
        Panel.MouseEnter += (_, _) => { if (!Expanded && !Motion.Reduced) _open.Start(); };
        Pill.MouseLeftButtonUp += (_, _) => Expand();
        PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) { Collapse(); e.Handled = true; } };
        Player.Attach(shell.Media);
        _verse.Tick += (_, _) => { if (_shell.Media.Line.Now != _line) Update(); };
        shell.Media.Changed += Update;
        shell.Alerts.Changed += ShowAlerts;
        shell.Alerts.Changed += Flash;
        _flashOff.Tick += (_, _) => { _flashOff.Stop(); _flash = null; Update(); };
        ShowAlerts();
        AttachExtras();
        ShowTab(0);
        Update();
    }

    private readonly DispatcherTimer _verse = new() { Interval = TimeSpan.FromMilliseconds(250) };
    private string _line = "";

    private void ToggleLyrics(object sender, RoutedEventArgs e)
    {
        _shell.Settings.Lyrics = !_shell.Settings.Lyrics;
        _shell.Save();
        _shell.Media.WantLyrics = _shell.Settings.Lyrics;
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
        _open.Stop();
        _close.Stop();
        var opening = !Expanded;
        if (opening && Pill.Visibility == Visibility.Visible)
        {
            Update();
            ShowTab(_summaryTab);
        }
        else if (opening) Fill(_tab);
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
        _open.Stop();
        _close.Stop();
        if (!Expanded) return;
        Expanded = false;
        Motion.Morph(Panel, _pill, false, () =>
        {
            if (Expanded) return;
            Panel.Visibility = Visibility.Collapsed;
            Pill.Visibility = Visibility.Visible;
            Update();
            _shell.Reschedule();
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

        var summary = IslandSummary.Select(_flash, f.Active, f.Finished, f.Paused, Time(f.Remaining),
            m.HasMedia, m.Playing, m.Line.Now is { Length: > 1 } verse ? verse : m.Title, DateTime.Now.ToString(_shell.Settings.Use24Hours ? "HH:mm" : "h:mm", Dates.PtBr));
        _summaryTab = summary.Tab;
        _line = m.Line.Now;
        if (IsVisible && !Expanded && m.Playing && m.HasLyrics) _verse.Start(); else _verse.Stop();
        LyricsButton.Visibility = _tab == 0 ? Visibility.Visible : Visibility.Collapsed;
        if (_shell.Settings.Lyrics) { LyricsButton.SetResourceReference(BackgroundProperty, "AccentBrush"); LyricsButton.SetResourceReference(ForegroundProperty, "OnAccentBrush"); }
        else { LyricsButton.ClearValue(BackgroundProperty); LyricsButton.ClearValue(ForegroundProperty); }
        PillText.Text = summary.Text;
        PillText.ToolTip = summary.Text;
        PillIcon.Text = summary.Glyph;
        PillIcon.Visibility = summary.Glyph.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
        PillCover.Source = summary.Media ? m.Cover : null;
        PillCover.Visibility = PillCover.Source != null ? Visibility.Visible : Visibility.Collapsed;
        PillToggle.Content = glyph;
        PillToggle.Visibility = summary.Media && m.CanToggle ? Visibility.Visible : Visibility.Collapsed;
        Wave.Visibility = summary.Media && m.Playing ? Visibility.Visible : Visibility.Collapsed;
        AnimateBars(Pill.IsVisible && !Expanded && Wave.Visibility == Visibility.Visible && !Motion.Reduced);
        SetWash(_tab == 0 && m.HasMedia && !_shell.Settings.Solid && !SystemParameters.HighContrast, m.Cover);

        Player.Update();

        FocusTime.Text = f.Active ? Time(f.Remaining) : "25:00";
        FocusTime.Cell = FocusTime.Text.Length > 5 ? 3.6 : 5;
        FocusStatus.Text = f.Finished ? "Acabou o tempo. Continue com +5 min ou encerre." : f.Paused ? "Pausado" : f.Active ? "Focando" : "Escolha quantos minutos.";
        FocusControls.Visibility = f.Active ? Visibility.Visible : Visibility.Collapsed;
        FocusPause.Content = f.Paused ? "Retomar" : "Pausar";
    }

    private void Tab(object sender, RoutedEventArgs e) => ShowTab(int.Parse((string)((Button)sender).Tag));
    public void ShowTab(int index)
    {
        if (_tab == index || index is < 0 or > 7) return;
        _tab = index;
        var previousHeight = Pages.ActualHeight;
        var tabs = new[] { TabMusic, TabTasks, TabFocus, TabMore, TabAlerts, TabMixer, TabClip, TabShelf };
        for (var i = 0; i < tabs.Length; i++)
        {
            tabs[i].SetResourceReference(ForegroundProperty, i == index ? "TextBrush" : "Text2Brush");
            if (i == index) tabs[i].SetResourceReference(BackgroundProperty, "HoverBrush");
            else tabs[i].Background = Brushes.Transparent;
        }
        LayoutActions.Visibility = index == 3 ? Visibility.Visible : Visibility.Collapsed;
        var pages = new FrameworkElement[] { MusicPage, TasksPage, FocusPage, MorePage, AlertsPage, MixerPage, ClipPage, ShelfPage };
        Fill(index);
        for (var i = 0; i < pages.Length; i++)
        {
            if (Expanded && i == index) Motion.Appear(pages[i], 5);
            pages[i].Visibility = i == index ? Visibility.Visible : Visibility.Collapsed;
        }
        Update();
        if (Expanded && previousHeight > 0 && Pages.ActualWidth > 0 && Panel.Clip == null)
        {
            var page = pages[index];
            page.Measure(new Size(Pages.ActualWidth, double.PositiveInfinity));
            Motion.Resize(Pages, previousHeight, page.DesiredSize.Height);
        }
    }

    private void SetWash(bool enabled, ImageSource? cover)
    {
        if (_washEnabled == enabled && ReferenceEquals(_cover, cover)) return;
        _washEnabled = enabled;
        _cover = cover;
        AlbumWash.Background = null;
        if (!enabled || cover is not BitmapSource bitmap || bitmap.PixelWidth == 0 || bitmap.PixelHeight == 0) return;
        var dark = _shell.Settings.DarkControls || Looks.IsDark(_shell.Settings.ThemeMode, DateTime.Now) || Looks.AlwaysDark(_shell.Settings.Look);
        var tint = (Color)ColorConverter.ConvertFromString(Tint(bitmap, dark));
        AlbumWash.Background = new LinearGradientBrush(Color.FromArgb(0x30, tint.R, tint.G, tint.B), Color.FromArgb(0xF2, tint.R, tint.G, tint.B), 90);
    }

    /// <summary>Cor média dos pixels mais vivos da capa.</summary>
    private static string Tint(BitmapSource cover, bool dark)
    {
        var small = new FormatConvertedBitmap(new TransformedBitmap(cover, new ScaleTransform(8d / cover.PixelWidth, 8d / cover.PixelHeight)), PixelFormats.Bgra32, null, 0);
        var pixels = new byte[small.PixelWidth * small.PixelHeight * 4];
        small.CopyPixels(pixels, small.PixelWidth * 4, 0);
        double r = 0, g = 0, b = 0, total = 0;
        for (var i = 0; i < pixels.Length; i += 4)
        {
            var weight = 1 + Math.Max(pixels[i], Math.Max(pixels[i + 1], pixels[i + 2])) - Math.Min(pixels[i], Math.Min(pixels[i + 1], pixels[i + 2]));
            (b, g, r, total) = (b + pixels[i] * weight, g + pixels[i + 1] * weight, r + pixels[i + 2] * weight, total + weight);
        }
        return CoverTint.From((byte)(r / total), (byte)(g / total), (byte)(b / total), dark);
    }

    private void AnimateBars(bool play)
    {
        if (play == _movingBars) return;
        _movingBars = play;
        int i = 0;
        foreach (Border bar in Wave.Children)
        {
            var ms = new[] { 290, 195, 260, 225 }[i++];
            bar.RenderTransform.BeginAnimation(ScaleTransform.ScaleYProperty, play ? new DoubleAnimation(3 / bar.Height, 13 / bar.Height, TimeSpan.FromMilliseconds(ms))
            {
                AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever,
                EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
            } : null);
        }
    }

    private void Fold(object sender, RoutedEventArgs e) => Collapse();
    private void OpenFiles(object sender, RoutedEventArgs e) { Collapse(); _shell.OpenFiles(); }
    private void FocusShortcut(object sender, RoutedEventArgs e) => ShowTab(2);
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
