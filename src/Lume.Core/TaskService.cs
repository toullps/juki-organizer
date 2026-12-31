namespace Lume.Core;

/// <summary>Fonte única de tarefas para widgets, barra do topo e painel.</summary>
public sealed class TaskService(LumeStore store, JukiService juki, Func<DateOnly> today)
{
    public TaskOverlay Overlay { get; private set; } = store.Overlay();
    public event Action? Changed;
    public void Refresh() => Changed?.Invoke();
    public DateOnly Today => today();
    public JukiService Juki => juki;

    public List<TaskItem> All()
    {
        var t = today();
        var from = t.AddDays(-30);
        var to = t.AddDays(60);
        var all = TaskDocument.Project(store.LocalDoc(), TaskSource.Local, from, to);
        if (juki.Connected && store.JukiView() is { } doc) all.AddRange(TaskDocument.Project(doc, TaskSource.Juki, from, to));
        return all;
    }

    private void Run(TaskSource source, TaskOp op)
    {
        if (source == TaskSource.Juki) store.Enqueue(op); else store.ApplyLocal(op);
        Changed?.Invoke();
        if (source == TaskSource.Juki) _ = juki.SyncAsync();
    }

    /// <summary>Cria para hoje. Com o Juki conectado, a tarefa vai para lá (e aparece no celular).</summary>
    public void Add(string title, DateOnly? date, string? repeat = null)
    {
        if (string.IsNullOrWhiteSpace(title)) return;
        Run(juki.Connected ? TaskSource.Juki : TaskSource.Local, TaskOp.Add(title, date, repeat));
    }

    public void SetDone(TaskItem t, bool done) => Run(t.Source, TaskOp.Done(t, done));
    public void Move(TaskItem t, DateOnly? date) => Run(t.Source, TaskOp.Move(t, date));
    public void Edit(TaskItem t, string title, DateOnly? date, string? time, string? priority, string? notes) =>
        Run(t.Source, TaskOp.Edit(t, title, date, time, priority, notes));
    public void Archive(TaskItem t, bool archived) => Run(t.Source, TaskOp.Archive(t, archived));

    public void TogglePin(TaskItem t)
    {
        if (!Overlay.Pinned.Remove(t.Key)) Overlay.Pinned.Add(t.Key);
        store.SaveOverlay(Overlay);
        Changed?.Invoke();
    }

    /// <summary>Sobe ou desce um item dentro da lista exibida.</summary>
    public void Reorder(IReadOnlyList<TaskItem> list, TaskItem item, int delta)
    {
        var keys = list.Select(i => i.Key).ToList();
        var at = keys.IndexOf(item.Key);
        var to = at + delta;
        if (at < 0 || to < 0 || to >= keys.Count) return;
        (keys[at], keys[to]) = (keys[to], keys[at]);
        for (var i = 0; i < keys.Count; i++) Overlay.Order[keys[i]] = i;
        store.SaveOverlay(Overlay);
        Changed?.Invoke();
    }
}
