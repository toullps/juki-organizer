using System.Text.Json.Nodes;

namespace Lume.Core;

/// <summary>Porte fiel de src/domain/recurrence.ts do Juki Organizer.</summary>
public static class Recurrence
{
    private const int MaxIter = 5000;

    public static List<DateOnly> Dates(DateOnly start, JsonObject rule, DateOnly from, DateOnly to)
    {
        var outList = new List<DateOnly>();
        var end = rule["end"] as JsonObject;
        var endType = end.Str("type") ?? "nunca";
        var maxCount = endType == "vezes" ? end.Int("count") ?? int.MaxValue : int.MaxValue;
        var endDate = endType == "data" ? Core.Dates.Parse(end.Str("date")) : null;
        var count = 0;
        void Push(DateOnly d) { count++; if (d >= from && d <= to) outList.Add(d); }
        bool Stop(DateOnly d) => d > to || (endDate is { } e && d > e) || count >= maxCount;

        var interval = Math.Max(1, rule.Int("interval") ?? 1);
        var freq = rule.Str("freq");
        switch (freq)
        {
            case "diaria":
            case "intervalo":
            {
                var step = freq == "diaria" ? 1 : interval;
                var d = start;
                if (maxCount == int.MaxValue && from > start)
                    d = start.AddDays((from.DayNumber - start.DayNumber) / step * step);
                for (var i = 0; i < MaxIter && !Stop(d); i++) { Push(d); d = d.AddDays(step); }
                break;
            }
            case "semanal":
            {
                var d = start;
                for (var i = 0; i < MaxIter && !Stop(d); i++) { Push(d); d = d.AddDays(7 * interval); }
                break;
            }
            case "dias_semana":
            {
                var days = (rule["weekdays"] as JsonArray)?.Select(n => (int)double.Parse(n!.ToJsonString(), System.Globalization.CultureInfo.InvariantCulture)).ToHashSet() ?? [];
                if (days.Count == 0) days.Add((int)start.DayOfWeek);
                var d = start;
                for (var i = 0; i < MaxIter * 7 && !Stop(d); i++)
                {
                    if (days.Contains((int)d.DayOfWeek)) Push(d);
                    d = d.AddDays(1);
                }
                break;
            }
            case "mensal":
            case "anual":
            {
                var months = freq == "anual" ? 12 * interval : interval;
                for (var i = 0; i < MaxIter; i++)
                {
                    // AddMonths já limita ao último dia e parte sempre do dia original.
                    var d = start.AddMonths(i * months);
                    if (Stop(d)) break;
                    Push(d);
                }
                break;
            }
        }
        return outList;
    }

    public static bool IsPaused(JsonObject task, DateOnly date) =>
        task["pauses"] is JsonArray pauses && pauses.OfType<JsonObject>().Any(p =>
            Core.Dates.Parse(p.Str("from")) is { } f && Core.Dates.Parse(p.Str("to")) is { } t && date >= f && date <= t);
}
