using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Lume.Desktop.Services;

namespace Lume.Desktop.Widgets;

/// <summary>Player usado na faixa do topo e no widget de música.</summary>
public partial class PlayerView : UserControl
{
    private MediaService? _media;
    private bool _dragging;

    public PlayerView()
    {
        InitializeComponent();
        Seek.PreviewMouseLeftButtonDown += (_, _) => _dragging = true;
        Seek.PreviewMouseLeftButtonUp += (_, _) => { _dragging = false; _media?.Seek(Seek.Value); };
        Seek.LostMouseCapture += (_, _) => _dragging = false;
        Seek.KeyUp += (_, e) => { if (e.Key is System.Windows.Input.Key.Left or System.Windows.Input.Key.Right) _media?.Seek(Seek.Value); };
    }

    public void Attach(MediaService media)
    {
        _media = media;
        media.Changed += Update;
        Update();
    }

    private static string Time(TimeSpan t) => t.TotalHours >= 1 ? t.ToString(@"h\:mm\:ss") : t.ToString(@"m\:ss");

    public void Update()
    {
        if (_media is not { } m) return;
        Empty.Text = m.State;
        Empty.Visibility = m.HasMedia ? Visibility.Collapsed : Visibility.Visible;
        Area.Visibility = m.HasMedia ? Visibility.Visible : Visibility.Collapsed;
        if (!ReferenceEquals((Cover.Background as ImageBrush)?.ImageSource, m.Cover))
            Cover.Background = m.Cover is null ? null : new ImageBrush(m.Cover) { Stretch = Stretch.UniformToFill };
        SongTitle.Text = m.Title;
        SongArtist.Text = m.Artist;
        SongState.Text = m.Warning ?? m.State + " · " + m.Source;
        Play.Content = m.Playing ? "\uE769" : "\uE768";
        Play.IsEnabled = m.CanToggle;
        Prev.IsEnabled = m.CanPrevious;
        Next.IsEnabled = m.CanNext;
        Seek.IsEnabled = m.CanSeek;
        if (!_dragging) Seek.Value = m.Duration > TimeSpan.Zero ? m.Position / m.Duration : 0;
        Elapsed.Text = Time(m.Position);
        Total.Text = Time(m.Duration);
        SourceButton.Content = "Trocar player (" + m.Sources + " abertos)";
        SourceButton.Visibility = m.Sources > 1 ? Visibility.Visible : Visibility.Collapsed;
    }

    private void Toggle(object sender, RoutedEventArgs e) => _media?.Toggle();
    private void Previous(object sender, RoutedEventArgs e) => _media?.Previous();
    private void NextTrack(object sender, RoutedEventArgs e) => _media?.Next();
    private void ChangeSource(object sender, RoutedEventArgs e) => _media?.NextSource();
}
