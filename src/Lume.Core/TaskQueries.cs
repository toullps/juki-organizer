namespace Lume.Core;

/// <summary>Ajustes só deste computador (o Juki não tem "fixar" nem ordem manual).</summary>
public sealed class TaskOverlay
{
    public HashSet<string> Pinned { get; set; } = [];
    public Dictionary<string, double> Order { get; set; } = [];
}

public static class TaskQueries
{
    /// <summary>Fixados, depois com horário, depois a ordem manual (ou de criação).</summary>
    public static List<TaskItem> Sort(IEnumerable<TaskItem> items, TaskOverlay overlay) => items
        .OrderByDescending(i => overlay.Pinned.Contains(i.Key))
        .ThenBy(i => i.Time is null)
        .ThenBy(i => i.Time, StringComparer.Ordinal)
        .ThenBy(i => overlay.Order.TryGetValue(i.Key, out var o) ? o : double.MaxValue)
        .ThenBy(i => i.CreatedAt, StringComparer.Ordinal)
        .ThenBy(i => i.Key, StringComparer.Ordinal)
        .ToList();

    public static List<TaskItem> Today(IEnumerable<TaskItem> all, DateOnly today, TaskOverlay o) =>
        Sort(all.Where(i => i.Date == today && !i.Done), o);

    /// <summary>Atrasadas: simples nunca somem; de cada rotina, só a mais recente dos últimos 3 dias.</summary>
    public static List<TaskItem> Overdue(IEnumerable<TaskItem> all, DateOnly today, TaskOverlay o)
    {
        var pending = all.Where(i => !i.Done && i.Date < today).ToList();
        var routines = pending.Where(i => i.Recurring && i.Date >= today.AddDays(-3))
            .GroupBy(i => (i.Source, i.TaskId)).Select(g => g.MaxBy(i => i.Date)!);
        return pending.Where(i => !i.Recurring).Concat(routines).OrderBy(i => i.Date).ThenBy(i => i.CreatedAt, StringComparer.Ordinal).ToList();
    }

    /// <summary>Futuras: de cada rotina, só a próxima.</summary>
    public static List<TaskItem> Upcoming(IEnumerable<TaskItem> all, DateOnly today, TaskOverlay o)
    {
        var future = all.Where(i => !i.Done && i.Date > today).OrderBy(i => i.Date).ToList();
        var seen = new HashSet<(TaskSource, string)>();
        return future.Where(i => !i.Recurring || seen.Add((i.Source, i.TaskId))).ToList();
    }

    public static List<TaskItem> NoDate(IEnumerable<TaskItem> all, TaskOverlay o) => Sort(all.Where(i => i.Date is null && !i.Done), o);

    public static List<TaskItem> Completed(IEnumerable<TaskItem> all) =>
        all.Where(i => i.Done).OrderByDescending(i => i.CompletedAt, StringComparer.Ordinal).ToList();
}
