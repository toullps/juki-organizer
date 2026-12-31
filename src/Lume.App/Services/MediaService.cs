using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Windows.Media.Control;

namespace Lume.Desktop.Services;

using Session = GlobalSystemMediaTransportControlsSession;
using Manager = GlobalSystemMediaTransportControlsSessionManager;

/// <summary>Música/vídeo tocando em qualquer player que o Windows conheça (Spotify, navegador...).</summary>
public sealed class MediaService(Dispatcher dispatcher)
{
    private Manager? _manager;
    private Session? _session;
    private int _chosen = -1;

    public string Title { get; private set; } = "";
    public string Artist { get; private set; } = "";
    public string Source { get; private set; } = "";
    public BitmapImage? Cover { get; private set; }
    public bool HasMedia { get; private set; }
    public bool Playing { get; private set; }
    public bool CanNext { get; private set; }
    public bool CanPrevious { get; private set; }
    public bool CanToggle { get; private set; }
    public int Sources { get; private set; }
    private TimeSpan _position;
    private DateTimeOffset _updated;
    /// <summary>O Windows informa a posição de tempos em tempos; entre um aviso e outro, contamos.</summary>
    public TimeSpan Position
    {
        get
        {
            var p = Playing && _updated > DateTimeOffset.MinValue ? _position + (DateTimeOffset.Now - _updated) : _position;
            return p < TimeSpan.Zero ? TimeSpan.Zero : Duration > TimeSpan.Zero && p > Duration ? Duration : p;
        }
    }
    public TimeSpan Duration { get; private set; }
    public event Action? Changed;

    public async Task StartAsync()
    {
        try
        {
            _manager = await Manager.RequestAsync();
            _manager.SessionsChanged += (_, _) => dispatcher.BeginInvoke(() => { _chosen = -1; Attach(); });
            _manager.CurrentSessionChanged += (_, _) => dispatcher.BeginInvoke(Attach);
            Attach();
        }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or UnauthorizedAccessException) { }
    }

    private void Attach()
    {
        if (_manager is null) return;
        var sessions = _manager.GetSessions();
        Sources = sessions.Count;
        var next = _chosen >= 0 && _chosen < sessions.Count ? sessions[_chosen] : _manager.GetCurrentSession();
        if (_session is not null)
        {
            _session.MediaPropertiesChanged -= OnMedia;
            _session.PlaybackInfoChanged -= OnPlayback;
            _session.TimelinePropertiesChanged -= OnTimeline;
        }
        _session = next;
        if (_session is not null)
        {
            _session.MediaPropertiesChanged += OnMedia;
            _session.PlaybackInfoChanged += OnPlayback;
            _session.TimelinePropertiesChanged += OnTimeline;
        }
        _ = RefreshAsync();
    }

    private void OnMedia(Session s, MediaPropertiesChangedEventArgs e) => dispatcher.BeginInvoke(() => _ = RefreshAsync());
    private void OnPlayback(Session s, PlaybackInfoChangedEventArgs e) => dispatcher.BeginInvoke(() => _ = RefreshAsync());
    private void OnTimeline(Session s, TimelinePropertiesChangedEventArgs e) => dispatcher.BeginInvoke(() => _ = RefreshAsync());

    private async Task RefreshAsync()
    {
        var session = _session;
        if (session is null) { HasMedia = false; Cover = null; Changed?.Invoke(); return; }
        try
        {
            var media = await session.TryGetMediaPropertiesAsync();
            var info = session.GetPlaybackInfo();
            var time = session.GetTimelineProperties();
            BitmapImage? cover = null;
            if (media.Thumbnail is not null)
            {
                using var stream = await media.Thumbnail.OpenReadAsync();
                using var copy = new MemoryStream();
                await stream.AsStreamForRead().CopyToAsync(copy);
                copy.Position = 0;
                cover = new BitmapImage();
                cover.BeginInit();
                cover.CacheOption = BitmapCacheOption.OnLoad;
                cover.DecodePixelWidth = 128;
                cover.StreamSource = copy;
                cover.EndInit();
                cover.Freeze();
            }
            if (session != _session) return;
            (Title, Artist, Cover) = (media.Title, media.Artist, cover);
            HasMedia = !string.IsNullOrEmpty(Title);
            Source = session.SourceAppUserModelId.Split('!')[0].Replace(".exe", "", StringComparison.OrdinalIgnoreCase);
            Playing = info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            CanNext = info.Controls.IsNextEnabled;
            CanPrevious = info.Controls.IsPreviousEnabled;
            CanToggle = info.Controls.IsPlayPauseToggleEnabled || info.Controls.IsPlayEnabled || info.Controls.IsPauseEnabled;
            _position = time.Position;
            _updated = time.LastUpdatedTime.Year > 2000 ? time.LastUpdatedTime : DateTimeOffset.MinValue;
            Duration = time.EndTime - time.StartTime;
        }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or NotSupportedException or IOException) { HasMedia = false; }
        Changed?.Invoke();
    }

    public void Toggle() => _ = _session?.TryTogglePlayPauseAsync().AsTask();
    public void Next() => _ = _session?.TrySkipNextAsync().AsTask();
    public void Previous() => _ = _session?.TrySkipPreviousAsync().AsTask();
    public void NextSource()
    {
        if (Sources < 2) return;
        _chosen = (_chosen + 1) % Sources;
        Attach();
    }
}
