namespace Lume.Core;

public sealed record Alert(uint Id, string App, string Title, string Body, DateTimeOffset At);

/// <summary>Quais avisos do Windows entram na faixa. Só conversas; o resto é ignorado.</summary>
public static class AlertFilter
{
    private static readonly string[] Apps = ["Discord", "Telegram", "WhatsApp"];

    public static List<Alert> Recent(IEnumerable<Alert> all, int max = 4) =>
        all.Where(a => Apps.Any(x => a.App.Contains(x, StringComparison.OrdinalIgnoreCase)))
           .OrderByDescending(a => a.At).ThenByDescending(a => a.Id).Take(max).ToList();
}
