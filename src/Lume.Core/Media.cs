namespace Lume.Core;

public sealed record MediaCandidate(string AppId, bool Playing);

/// <summary>Regras da música que não dependem do Windows (por isso têm testes).</summary>
public static class MediaPick
{
    public static bool IsSpotify(string appId) => appId.Contains("Spotify", StringComparison.OrdinalIgnoreCase);

    /// <summary>Escolha da pessoa; senão Spotify tocando, o que estiver tocando, Spotify pausado, o atual.</summary>
    public static int Choose(IReadOnlyList<MediaCandidate> s, string? chosen, int current)
    {
        if (s.Count == 0) return -1;
        int Find(Func<MediaCandidate, bool> match)
        {
            for (var i = 0; i < s.Count; i++) if (match(s[i])) return i;
            return -1;
        }
        var at = chosen is null ? -1 : Find(c => c.AppId == chosen);
        if (at < 0) at = Find(c => c.Playing && IsSpotify(c.AppId));
        if (at < 0 && current >= 0 && current < s.Count && s[current].Playing) at = current;
        if (at < 0) at = Find(c => c.Playing);
        if (at < 0) at = Find(c => IsSpotify(c.AppId));
        if (at < 0) at = current >= 0 && current < s.Count ? current : 0;
        return at;
    }

    public static string Name(string appId)
    {
        foreach (var (key, name) in new[] { ("spotify", "Spotify"), ("chrome", "Chrome"), ("msedge", "Edge"), ("firefox", "Firefox"), ("308046B0AF4A39CB", "Firefox"), ("brave", "Brave"), ("opera", "Opera"), ("zunemusic", "Reprodutor do Windows"), ("vlc", "VLC") })
            if (appId.Contains(key, StringComparison.OrdinalIgnoreCase)) return name;
        var id = appId.Split('!')[0];
        return id.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? id[..^4] : id;
    }

    /// <summary>O Windows informa a posição de tempos em tempos; entre um aviso e outro, contamos.</summary>
    public static TimeSpan Position(TimeSpan reported, DateTimeOffset updated, DateTimeOffset now, bool playing, TimeSpan duration, double rate = 1)
    {
        var p = playing && updated > DateTimeOffset.MinValue ? reported + (now - updated) * rate : reported;
        if (p < TimeSpan.Zero) return TimeSpan.Zero;
        return duration > TimeSpan.Zero && p > duration ? duration : p;
    }
}
