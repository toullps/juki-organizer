using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Lume.Core;

public readonly record struct LyricLine(TimeSpan At, string Text);

/// <summary>Letras sincronizadas do LRCLIB (serviço aberto, sem conta). Só saem o nome da faixa e o do artista.</summary>
public static partial class Lyrics
{
    [GeneratedRegex(@"\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]")]
    private static partial Regex Stamp();

    public static IReadOnlyList<LyricLine> Parse(string? lrc)
    {
        var lines = new List<LyricLine>();
        foreach (var raw in (lrc ?? "").Split('\n'))
        {
            var stamps = Stamp().Matches(raw);
            if (stamps.Count == 0) continue;
            var text = Stamp().Replace(raw, "").Trim();
            foreach (Match m in stamps)
            {
                var fraction = m.Groups[3].Success ? double.Parse("0." + m.Groups[3].Value, CultureInfo.InvariantCulture) : 0;
                lines.Add(new(TimeSpan.FromSeconds(int.Parse(m.Groups[1].Value) * 60 + int.Parse(m.Groups[2].Value) + fraction), text));
            }
        }
        return [.. lines.OrderBy(l => l.At)];
    }

    /// <summary>Índice do verso em andamento, ou -1 antes do primeiro.</summary>
    public static int Index(IReadOnlyList<LyricLine> lines, TimeSpan position)
    {
        var index = -1;
        while (index + 1 < lines.Count && lines[index + 1].At <= position) index++;
        return index;
    }

    /// <summary>Verso atual e o próximo. Trechos sem canto aparecem como ♪.</summary>
    public static (string Now, string Next) At(IReadOnlyList<LyricLine> lines, TimeSpan position)
    {
        if (lines.Count == 0) return ("", "");
        var i = Index(lines, position);
        string Text(int k) => k >= lines.Count ? "" : lines[k].Text.Length == 0 ? "♪" : lines[k].Text;
        return (i < 0 ? "♪" : Text(i), Text(i + 1));
    }

    /// <summary>Faixas muito longas costumam ser vídeos: não são consultadas.</summary>
    public static bool Worth(string title, string artist, TimeSpan duration) =>
        title.Length > 0 && artist.Length > 0 && duration > TimeSpan.FromSeconds(30) && duration <= TimeSpan.FromMinutes(12);

    /// <summary>Entre os resultados, o com tempo marcado e duração mais próxima (até 3 s de diferença).</summary>
    public static IReadOnlyList<LyricLine> Pick(string json, TimeSpan duration)
    {
        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind != JsonValueKind.Array) return [];
        string? best = null;
        var gap = 3.01;
        foreach (var item in doc.RootElement.EnumerateArray())
        {
            if (!item.TryGetProperty("syncedLyrics", out var synced) || synced.ValueKind != JsonValueKind.String) continue;
            if (!item.TryGetProperty("duration", out var d) || d.ValueKind != JsonValueKind.Number) continue;
            var difference = Math.Abs(d.GetDouble() - duration.TotalSeconds);
            if (difference < gap) (best, gap) = (synced.GetString(), difference);
        }
        return Parse(best);
    }

    public static async Task<IReadOnlyList<LyricLine>> FetchAsync(HttpClient http, string title, string artist, TimeSpan duration, CancellationToken cancel = default)
    {
        var url = "https://lrclib.net/api/search?track_name=" + Uri.EscapeDataString(title) + "&artist_name=" + Uri.EscapeDataString(artist);
        return Pick(await http.GetStringAsync(url, cancel), duration);
    }
}

/// <summary>Cor de fundo tirada da capa, ajustada até o texto continuar legível.</summary>
public static class CoverTint
{
    public static string From(byte r, byte g, byte b, bool dark)
    {
        var color = $"#{r:X2}{g:X2}{b:X2}";
        var text = dark ? "#FFFFFF" : "#2A2627";
        for (var step = 0; step < 20 && Looks.Contrast(color, text) < 7; step++)
            color = Looks.Over(dark ? "#26000000" : "#26FFFFFF", color);
        return color;
    }
}
