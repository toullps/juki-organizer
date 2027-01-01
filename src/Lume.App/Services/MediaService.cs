using System.Text;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Lume.Core;
using Windows.Media.Control;

namespace Lume.Desktop.Services;

using Session = GlobalSystemMediaTransportControlsSession;
using Manager = GlobalSystemMediaTransportControlsSessionManager;
using Status = GlobalSystemMediaTransportControlsSessionPlaybackStatus;

/// <summary>Música/vídeo de qualquer player que o Windows conheça (Spotify, navegador...). Sem login.</summary>
public sealed class MediaService(Dispatcher dispatcher)
{
    private Manager? _manager;
    private Session? _session;
    private readonly List<Session> _watched = [];
    private string? _chosen;
    private int _version;

    public string Title { get; private set; } = "";
    public string Artist { get; private set; } = "";
    public string Source { get; private set; } = "";
    public ImageSource? Cover { get; private set; }
    public bool HasMedia { get; private set; }
    public bool Playing { get; private set; }
    public bool CanNext { get; private set; }
    public bool CanPrevious { get; private set; }
    public bool CanToggle { get; private set; }
    public bool CanSeek { get; private set; }
    public int Sources { get; private set; }
    public string State { get; private set; } = "Nenhum player aberto.";
    public string? Warning { get; private set; }
    private TimeSpan _position, _start;
    private DateTimeOffset _updated;
    private double _rate = 1;
    public TimeSpan Duration { get; private set; }
    public TimeSpan Position => MediaPick.Position(_position, _updated, DateTimeOffset.Now, Playing, Duration, _rate);
    public event Action? Changed;

    private static readonly HttpClient Web = NewClient();
    private IReadOnlyList<LyricLine> _lyrics = [];
    private string _lyricsKey = "";
    private bool _wantLyrics;
    public bool WantLyrics
    {
        get => _wantLyrics;
        set { if (_wantLyrics == value) return; _wantLyrics = value; _ = LoadLyricsAsync(); }
    }
    public bool HasLyrics => _wantLyrics && HasMedia && _lyrics.Count > 0;
    public (string Now, string Next) Line => HasLyrics ? Lyrics.At(_lyrics, Position) : ("", "");

    private static HttpClient NewClient()
    {
        var http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
        http.DefaultRequestHeaders.UserAgent.ParseAdd("LumeDesktop/0.2");
        return http;
    }

    private async Task LoadLyricsAsync()
    {
        var key = _wantLyrics && HasMedia && Lyrics.Worth(Title, Artist, Duration) ? Title + "\n" + Artist + "\n" + (int)Duration.TotalSeconds : "";
        if (key == _lyricsKey) return;
        _lyricsKey = key;
        _lyrics = [];
        Changed?.Invoke();
        if (key.Length == 0) return;
        try
        {
            var found = await Lyrics.FetchAsync(Web, Title, Artist, Duration);
            if (key != _lyricsKey) return; // a faixa já mudou
            _lyrics = found;
            Changed?.Invoke();
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
        {
            if (key == _lyricsKey) _lyricsKey = ""; // tenta de novo na próxima atualização do player
        }
    }

    public async Task StartAsync()
    {
        try
        {
            _manager = await Manager.RequestAsync();
            _manager.SessionsChanged += (_, _) => dispatcher.BeginInvoke(Attach);
            _manager.CurrentSessionChanged += (_, _) => dispatcher.BeginInvoke(Attach);
            Attach();
        }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or UnauthorizedAccessException)
        {
            State = "O Windows não liberou os controles de mídia.";
            Changed?.Invoke();
        }
    }

    private static bool IsPlaying(Session s) => s.GetPlaybackInfo()?.PlaybackStatus == Status.Playing;

    private void Attach()
    {
        if (_manager is null) return;
        foreach (var s in _watched)
        {
            s.MediaPropertiesChanged -= OnMedia;
            s.PlaybackInfoChanged -= OnPlayback;
            s.TimelinePropertiesChanged -= OnTimeline;
        }
        _watched.Clear();
        _watched.AddRange(_manager.GetSessions());
        foreach (var s in _watched)
        {
            s.MediaPropertiesChanged += OnMedia;
            s.PlaybackInfoChanged += OnPlayback;
            s.TimelinePropertiesChanged += OnTimeline;
        }
        Sources = _watched.Count;
        var current = _manager.GetCurrentSession()?.SourceAppUserModelId;
        var at = MediaPick.Choose([.. _watched.Select(s => new MediaCandidate(s.SourceAppUserModelId, IsPlaying(s)))],
            _chosen, _watched.FindIndex(s => s.SourceAppUserModelId == current));
        _session = at < 0 ? null : _watched[at];
        _ = RefreshAsync();
    }

    private void OnMedia(Session s, MediaPropertiesChangedEventArgs e) => dispatcher.BeginInvoke(() => _ = RefreshAsync());
    private void OnTimeline(Session s, TimelinePropertiesChangedEventArgs e) => dispatcher.BeginInvoke(() => _ = RefreshAsync());
    // outro player começou ou parou: pode ser hora de trocar
    private void OnPlayback(Session s, PlaybackInfoChangedEventArgs e) => dispatcher.BeginInvoke(Attach);

    private void Clear(string state)
    {
        (HasMedia, Playing, Cover, State) = (false, false, null, state);
        (_lyrics, _lyricsKey) = ([], "");
        (CanNext, CanPrevious, CanToggle, CanSeek) = (false, false, false, false);
        Changed?.Invoke();
    }

    private async Task RefreshAsync()
    {
        var session = _session;
        var version = ++_version;
        if (session is null) { Clear("Nenhum player aberto."); return; }
        try
        {
            var media = await session.TryGetMediaPropertiesAsync();
            ImageSource? cover = null;
            if (media?.Thumbnail is not null)
            {
                using var stream = await media.Thumbnail.OpenReadAsync();
                using var copy = new MemoryStream();
                await stream.AsStreamForRead().CopyToAsync(copy);
                copy.Position = 0;
                var image = new BitmapImage();
                image.BeginInit();
                image.CacheOption = BitmapCacheOption.OnLoad;
                image.DecodePixelWidth = 256;
                image.StreamSource = copy;
                image.EndInit();
                image.Freeze();
                cover = image;
            }
            if (version != _version) return; // chegou uma atualização mais nova
            var info = session.GetPlaybackInfo();
            var time = session.GetTimelineProperties();
            Source = MediaPick.Name(session.SourceAppUserModelId);
            if (string.IsNullOrEmpty(media?.Title)) { Clear(Source + " aberto, sem faixa."); return; }
            (Title, Artist, Cover, HasMedia) = (media.Title, media.Artist, cover, true);
            Playing = info.PlaybackStatus == Status.Playing;
            State = Playing ? "Tocando" : info.PlaybackStatus == Status.Paused ? "Pausado" : "Parado";
            CanNext = info.Controls.IsNextEnabled;
            CanPrevious = info.Controls.IsPreviousEnabled;
            CanToggle = info.Controls.IsPlayPauseToggleEnabled || info.Controls.IsPlayEnabled || info.Controls.IsPauseEnabled;
            _rate = info.PlaybackRate ?? 1;
            _start = time.StartTime;
            Duration = time.EndTime - time.StartTime;
            CanSeek = info.Controls.IsPlaybackPositionEnabled && Duration > TimeSpan.Zero;
            _position = time.Position - time.StartTime;
            _updated = time.LastUpdatedTime.Year > 2000 ? time.LastUpdatedTime : DateTimeOffset.MinValue;
        }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or NotSupportedException or IOException)
        {
            Clear("O player parou de responder.");
            return;
        }
        _ = LoadLyricsAsync();
        Changed?.Invoke();
    }

    private async Task Command(Func<Session, Windows.Foundation.IAsyncOperation<bool>> run)
    {
        if (_session is not { } session) return;
        bool ok;
        try { ok = await run(session); }
        catch (System.Runtime.InteropServices.COMException) { ok = false; }
        Warning = ok ? null : Source + " não aceitou o comando.";
        Changed?.Invoke();
    }

    public void Toggle() => _ = Command(s => s.TryTogglePlayPauseAsync());
    public void Next() => _ = Command(s => s.TrySkipNextAsync());
    public void Previous() => _ = Command(s => s.TrySkipPreviousAsync());
    public void Seek(double fraction)
    {
        if (!CanSeek) return;
        var target = _start + Duration * Math.Clamp(fraction, 0, 1);
        _ = Command(s => s.TryChangePlaybackPositionAsync(target.Ticks));
    }

    public void NextSource()
    {
        if (_watched.Count < 2 || _session is null) return;
        var at = _watched.IndexOf(_session);
        _chosen = _watched[(at + 1) % _watched.Count].SourceAppUserModelId;
        Attach();
    }

    /// <summary>Relatório sem nomes de músicas, para diagnosticar um player no PC de quem usa.</summary>
    public string Diagnose()
    {
        var b = new StringBuilder($"Sessões de mídia: {_watched.Count}\n");
        foreach (var s in _watched)
        {
            var i = s.GetPlaybackInfo();
            var t = s.GetTimelineProperties();
            b.AppendLine($"- {s.SourceAppUserModelId}{(s == _session ? " (em uso)" : "")}: {i.PlaybackStatus}; " +
                $"anterior={i.Controls.IsPreviousEnabled} próxima={i.Controls.IsNextEnabled} tocar/pausar={i.Controls.IsPlayPauseToggleEnabled} " +
                $"busca={i.Controls.IsPlaybackPositionEnabled} duração={(t.EndTime - t.StartTime).TotalSeconds:0}s");
        }
        return b.ToString();
    }

    /// <summary>Dados de exemplo para as capturas de tela da compilação.</summary>
    public void Preview()
    {
        (Title, Artist, Source, State, HasMedia, Playing) = ("Faixa de exemplo", "Artista fictício", "Spotify", "Pausado", true, false);
        (CanNext, CanPrevious, CanToggle, CanSeek, Sources) = (true, true, true, true, 2);
        (Duration, _position, _updated) = (TimeSpan.FromSeconds(168), TimeSpan.FromSeconds(64), DateTimeOffset.MinValue);
        _wantLyrics = true;
        _lyrics = [new(TimeSpan.FromSeconds(60), "verso de exemplo desta faixa"), new(TimeSpan.FromSeconds(70), "e o próximo verso vem aqui")];
        Cover = new DrawingImage(new GeometryDrawing(new LinearGradientBrush(Color.FromRgb(0xFF, 0xC1, 0xAA), Color.FromRgb(0x5A, 0x7F, 0xA8), 45), null, new RectangleGeometry(new System.Windows.Rect(0, 0, 64, 64))));
        Changed?.Invoke();
    }
}
