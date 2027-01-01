namespace Lume.Core;

/// <summary>Estado compacto da ilha, sem o corpo das mensagens.</summary>
public readonly record struct IslandSummary(string Text, string Glyph, bool Media, int Tab)
{
    public static IslandSummary Select(string? alert, bool focus, bool finished, bool paused, string remaining,
        bool media, bool playing, string title, string clock)
    {
        if (!string.IsNullOrWhiteSpace(alert)) return new(alert, "\uEA8F", false, 4);
        if (focus) return new(finished ? "Tempo!" : (paused ? "Pausa  " : "Foco  ") + remaining, "\uE916", false, 2);
        if (media) return new(string.IsNullOrWhiteSpace(title) ? (playing ? "Tocando" : "Pausado") : title, "", true, 0);
        return new(clock, "\uF0E2", false, 3);
    }
}
