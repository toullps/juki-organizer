using System.Text.Json.Nodes;

namespace Lume.Core;

public enum TaskSource { Local, Juki }

/// <summary>Uma linha na tela: tarefa simples ou uma ocorrência de rotina.</summary>
public sealed record TaskItem(
    TaskSource Source, string TaskId, string? Occurrence, string Title, DateOnly? Date, string? Time,
    bool Done, bool Recurring, string Category, string? Priority, string? Notes, string CreatedAt, string? CompletedAt)
{
    public string Key => $"{Source}:{TaskId}" + (Occurrence is null ? "" : "@" + Occurrence);
}

/// <summary>
/// Alteração pequena e idempotente. O mesmo formato vale para as tarefas locais e para o Juki,
/// e só mexe nos campos da tarefa alterada (o resto do documento fica intacto).
/// </summary>
public sealed record TaskOp(string Type, string TaskId, string At)
{
    public string? Occurrence { get; init; }
    public string? Title { get; init; }
    public string? Date { get; init; }
    public string? Time { get; init; }
    public string? Priority { get; init; }
    public string? Notes { get; init; }
    public bool Value { get; init; }

    public static string Now() => DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", System.Globalization.CultureInfo.InvariantCulture);
    public static TaskOp Add(string title, DateOnly? date) =>
        new("add", Guid.NewGuid().ToString("n"), Now()) { Title = title.Trim(), Date = date is { } d ? Dates.Iso(d) : null };
    public static TaskOp Done(TaskItem t, bool done) => new("done", t.TaskId, Now()) { Occurrence = t.Occurrence, Value = done };
    public static TaskOp Move(TaskItem t, DateOnly? date) =>
        new("move", t.TaskId, Now()) { Occurrence = t.Occurrence, Date = date is { } d ? Dates.Iso(d) : null };
    public static TaskOp Edit(TaskItem t, string title, DateOnly? date, string? time, string? priority, string? notes) =>
        new("edit", t.TaskId, Now()) { Occurrence = t.Occurrence, Title = title.Trim(), Date = date is { } d ? Dates.Iso(d) : null, Time = time, Priority = priority, Notes = notes };
    public static TaskOp Archive(TaskItem t, bool archived) => new("archive", t.TaskId, Now()) { Value = archived };
}

public static class TaskDocument
{
    public static JsonObject Empty() => new() { ["version"] = Branding.JukiDataVersion, ["tasks"] = new JsonArray() };

    private static JsonArray Tasks(JsonObject doc) => doc["tasks"] as JsonArray ?? throw new InvalidDataException("Documento sem lista de tarefas.");

    private static void Set(JsonObject o, string key, string? value)
    {
        if (string.IsNullOrEmpty(value)) o.Remove(key); else o[key] = value;
    }

    /// <summary>Aplica uma alteração. Devolve true se o documento mudou.</summary>
    public static bool Apply(JsonObject doc, TaskOp op)
    {
        var tasks = Tasks(doc);
        var task = tasks.OfType<JsonObject>().FirstOrDefault(t => t.Str("id") == op.TaskId);
        if (op.Type == "add")
        {
            if (task is not null || string.IsNullOrWhiteSpace(op.Title)) return false;
            var created = new JsonObject
            {
                ["id"] = op.TaskId, ["title"] = op.Title, ["kind"] = "tarefa", ["category"] = "pessoal",
                ["subtasks"] = new JsonArray(), ["attachmentIds"] = new JsonArray(), ["status"] = "pendente",
                ["createdAt"] = op.At, ["updatedAt"] = op.At,
            };
            Set(created, "date", op.Date);
            tasks.Insert(0, created);
            return true;
        }
        if (task is null) return false; // apagada em outro aparelho: não recria
        var before = task.ToJsonString();
        var recurring = op.Occurrence is not null && task["recurrence"] is JsonObject;

        switch (op.Type)
        {
            case "done" when recurring:
            {
                var occ = Occurrences(task);
                var cur = occ[op.Occurrence!] as JsonObject;
                var movedTo = cur.Str("movedTo");
                if (op.Value)
                {
                    if (cur.Str("status") == "concluida") break;
                    var state = new JsonObject { ["status"] = "concluida", ["at"] = op.At };
                    Set(state, "movedTo", movedTo);
                    occ[op.Occurrence!] = state;
                }
                else if (cur.Str("status") == "concluida")
                {
                    if (movedTo is null) occ.Remove(op.Occurrence!);
                    else occ[op.Occurrence!] = new JsonObject { ["status"] = "movida", ["movedTo"] = movedTo, ["at"] = op.At };
                }
                break;
            }
            case "done":
                if (op.Value == (task.Str("status") == "concluida")) break;
                task["status"] = op.Value ? "concluida" : "pendente";
                Set(task, "completedAt", op.Value ? op.At : null);
                break;
            case "move":
                MoveTask(task, op, recurring);
                break;
            case "edit":
                if (!string.IsNullOrWhiteSpace(op.Title)) task["title"] = op.Title;
                Set(task, "priority", op.Priority);
                Set(task, "description", op.Notes);
                Set(task, "time", op.Time);
                // Numa rotina, a data editada move só aquela ocorrência.
                if (op.Date is not null || !recurring) MoveTask(task, op, recurring);
                break;
            case "archive":
                if (op.Value) task["archived"] = true; else task.Remove("archived");
                break;
        }
        if (task.ToJsonString() == before) return false;
        task["updatedAt"] = op.At;
        return true;
    }

    private static void MoveTask(JsonObject task, TaskOp op, bool recurring)
    {
        if (recurring)
        {
            var occ = Occurrences(task);
            if (op.Date is null) return;
            if (op.Date == op.Occurrence) { if ((occ[op.Occurrence!] as JsonObject).Str("status") == "movida") occ.Remove(op.Occurrence!); }
            else if ((occ[op.Occurrence!] as JsonObject).Str("movedTo") != op.Date)
                occ[op.Occurrence!] = new JsonObject { ["status"] = "movida", ["movedTo"] = op.Date, ["at"] = op.At };
        }
        else
        {
            Set(task, "date", op.Date);
            if (op.Date is null) task.Remove("time");
        }
    }

    private static JsonObject Occurrences(JsonObject task)
    {
        if (task["occurrences"] is JsonObject o) return o;
        var created = new JsonObject();
        task["occurrences"] = created;
        return created;
    }

    /// <summary>Tarefas vivas com as ocorrências de rotinas entre from e to (tarefas simples sempre entram).</summary>
    public static List<TaskItem> Project(JsonObject doc, TaskSource source, DateOnly from, DateOnly to)
    {
        var result = new List<TaskItem>();
        foreach (var t in Tasks(doc).OfType<JsonObject>())
        {
            if (t.Bool("archived") || t.Bool("demo")) continue;
            var id = t.Str("id");
            var title = t.Str("title");
            if (id is null || title is null) continue;
            var date = Dates.Parse(t.Str("date"));
            var status = t.Str("status");
            TaskItem Make(DateOnly? d, string? occ, bool done, string? completedAt) => new(
                source, id, occ, title, d, t.Str("time"), done, occ is not null, t.Str("category") ?? "pessoal",
                t.Str("priority"), t.Str("description"), t.Str("createdAt") ?? "", completedAt);

            if (t["recurrence"] is not JsonObject rule || date is not { } start)
            {
                if (status != "cancelada") result.Add(Make(date, null, status == "concluida", t.Str("completedAt")));
                continue;
            }
            if (status == "cancelada") continue;
            var states = t["occurrences"] as JsonObject;
            var dates = Recurrence.Dates(start, rule, from.AddDays(-60), to);
            var seen = new HashSet<DateOnly>(dates);
            // ocorrências movidas cuja data original está fora da janela
            foreach (var kv in states ?? [])
                if (Dates.Parse(kv.Key) is { } o && kv.Value.Str("status") == "movida" && seen.Add(o)) dates.Add(o);
            foreach (var occ in dates)
            {
                var st = states?[Dates.Iso(occ)] as JsonObject;
                if (st is null && Recurrence.IsPaused(t, occ)) continue;
                var kind = st.Str("status");
                if (kind == "cancelada") continue;
                var shown = kind == "movida" ? Dates.Parse(st.Str("movedTo")) : Dates.Parse(st.Str("movedTo")) ?? occ;
                if (shown is not { } s || s < from || s > to) continue;
                result.Add(Make(s, Dates.Iso(occ), kind == "concluida", st.Str("at")));
            }
        }
        return result;
    }
}
