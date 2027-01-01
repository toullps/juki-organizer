using System.Globalization;
using System.Text.Json.Nodes;

namespace Lume.Core;

/// <summary>
/// Formato do Juki: um registro por coisa (task, occurrence, ledger, settings…). Porte das regras de
/// src/core (items.ts, actions.ts, ledger.ts, recurrence.ts). Campos que o Lume não conhece ficam intactos.
/// </summary>
public static class JukiRecords
{
    public static readonly string[] Kinds = ["task", "occurrence", "settings", "ledger"];
    /// <summary>Antes desta data o site não dá pontos.</summary>
    private const string PointsStart = "2027-01-01";
    private const int TaskPoints = 10;

    /// <summary>Junta o que veio da nuvem; em cada registro vale a edição mais recente.</summary>
    public static void Merge(JsonObject db, JsonObject record)
    {
        if (record.Str("id") is not { } id) return;
        if (db[id] is JsonObject mine && string.CompareOrdinal(record.Str("updatedAt"), mine.Str("updatedAt")) <= 0) return;
        db[id] = record.DeepClone();
    }

    private static JsonObject? Get(JsonObject db, string id) =>
        db[id] is JsonObject r && r.Str("deletedAt") is null ? r : null;

    private static IEnumerable<JsonObject> All(JsonObject db, string kind) =>
        db.Select(kv => kv.Value).OfType<JsonObject>().Where(r => r.Str("kind") == kind && r.Str("deletedAt") is null);

    private static void Set(JsonObject o, string key, string? value)
    {
        if (string.IsNullOrEmpty(value)) o.Remove(key); else o[key] = value;
    }

    private static int? PriorityNumber(string? p) => p switch { "alta" => 1, "media" => 2, "baixa" => 3, _ => null };
    private static string? PriorityName(int? p) => p switch { 1 => "alta", 2 => "media", 3 => "baixa", _ => null };
    private static string OccurrenceId(string taskId, string date) => $"occ:{taskId}:{date}";

    /// <summary>Aplica uma alteração e anota em <paramref name="changed"/> os registros que precisam ser enviados.</summary>
    public static void Apply(JsonObject db, TaskOp op, HashSet<string> changed, List<string>? conflicts = null)
    {
        void Save(JsonObject record)
        {
            var id = record.Str("id")!;
            // relógios diferentes não podem fazer a edição nova perder para a antiga
            var stamp = op.At;
            if ((db[id] as JsonObject).Str("updatedAt") is { } old && string.CompareOrdinal(old, stamp) >= 0 &&
                DateTime.TryParse(old, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var last))
                stamp = last.AddMilliseconds(1).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
            record["updatedAt"] = stamp;
            if (!ReferenceEquals(db[id], record)) db[id] = record;
            changed.Add(id);
        }

        if (op.Type == "add")
        {
            if (db[op.TaskId] is not null || string.IsNullOrWhiteSpace(op.Title)) return;
            var created = new JsonObject { ["id"] = op.TaskId, ["kind"] = "task", ["status"] = "open", ["title"] = op.Title, ["createdAt"] = op.At };
            Set(created, "date", op.Date);
            if (op.Repeat is not null && op.Date is not null) created["rule"] = Rule(op.Repeat);
            Save(created);
            return;
        }

        if (Get(db, op.TaskId) is not { } current) return; // apagada no site: não recria
        var task = (JsonObject)current.DeepClone();
        var occ = task["rule"] is JsonObject ? op.Occurrence : null;
        JsonObject? Occurrence() => occ is null ? null : Get(db, OccurrenceId(op.TaskId, occ));
        JsonObject OccurrenceCopy() => Occurrence() is { } o ? (JsonObject)o.DeepClone() : new JsonObject
        {
            ["id"] = OccurrenceId(op.TaskId, occ!), ["kind"] = "occurrence", ["taskId"] = op.TaskId,
            ["date"] = occ, ["status"] = "open", ["createdAt"] = op.At,
        };
        void SaveIfChanged(JsonObject record)
        {
            if (db[record.Str("id")!] is JsonObject old && old.ToJsonString() == record.ToJsonString()) return;
            Save(record);
        }

        switch (op.Type)
        {
            case "done":
            {
                var done = occ is null ? task.Str("status") == "done" : Occurrence().Str("status") == "done";
                if (op.Value == done) return;
                var day = LocalDay(op.At);
                var source = "task:" + (occ is null ? op.TaskId : $"{op.TaskId}@{occ}");
                if (occ is null)
                {
                    task["status"] = op.Value ? "done" : "open";
                    Set(task, "doneOn", op.Value ? day : null);
                    SaveIfChanged(task);
                }
                else
                {
                    var o = OccurrenceCopy();
                    o["status"] = op.Value ? "done" : "open";
                    Set(o, "doneOn", op.Value ? day : null);
                    SaveIfChanged(o);
                    var started = task.Str("status") == "doing";
                    var steps = (task["steps"] as JsonArray)?.OfType<JsonObject>().Where(s => s.Bool("done")).ToList() ?? [];
                    if (op.Value && (started || steps.Count > 0))
                    {
                        if (started) task["status"] = "open";
                        foreach (var s in steps) s["done"] = false;
                        SaveIfChanged(task);
                    }
                }
                Points(db, op, source, task.Str("title") ?? "", day, Save);
                break;
            }
            case "move":
                Move(db, task, occ, op.Date, OccurrenceCopy, SaveIfChanged);
                break;
            case "edit":
                Edit(db, task, occ, op, Occurrence(), OccurrenceCopy, SaveIfChanged, conflicts);
                break;
            case "archive":
                task["status"] = op.Value ? "archived" : "open";
                task.Remove("doneOn");
                SaveIfChanged(task);
                break;
        }
    }

    private static string LocalDay(string at) =>
        Dates.Iso(DateOnly.FromDateTime(DateTime.Parse(at, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal).ToLocalTime()));

    private static JsonObject Rule(string repeat)
    {
        var rule = new JsonObject
        {
            ["freq"] = repeat switch { "diaria" => "day", "mensal" => "month", "anual" => "year", _ => "week" },
            ["every"] = 1,
        };
        if (repeat == "dias_uteis") rule["weekdays"] = new JsonArray(1, 2, 3, 4, 5);
        return rule;
    }

    private static void Move(JsonObject db, JsonObject task, string? occ, string? to, Func<JsonObject> occurrence, Action<JsonObject> save)
    {
        if (occ is not null)
        {
            if (to is null) return;
            var o = occurrence();
            Set(o, "movedTo", to == occ ? null : to);
            if (to == occ && db[o.Str("id")!] is null) return;
            save(o);
            return;
        }
        var start = Dates.Parse(task.Str("date"));
        var end = Dates.Parse(task.Str("endDate"));
        Set(task, "date", to);
        if (to is null) { task.Remove("time"); task.Remove("rule"); task.Remove("endDate"); }
        else if (start is { } s && end is { } e && e > s && Dates.Parse(to) is { } t) task["endDate"] = Dates.Iso(t.AddDays(e.DayNumber - s.DayNumber));
        save(task);
    }

    private static void Edit(JsonObject db, JsonObject task, string? occ, TaskOp op, JsonObject? existing, Func<JsonObject> occurrence,
        Action<JsonObject> save, List<string>? conflicts)
    {
        // Só muda o que a pessoa mudou; se o mesmo campo mudou no site, o do site fica e avisamos.
        bool Wants(string field, string label, string? value, string? current)
        {
            if (op.Base is null) return true;
            var seen = op.Base.GetValueOrDefault(field) ?? "";
            if ((value ?? "") == seen) return false;
            if ((current ?? "") == seen || (current ?? "") == (value ?? "")) return true;
            conflicts?.Add($"“{task.Str("title")}”: {label} mudou no site enquanto você editava. Mantive o do site.");
            return false;
        }
        var date = occ is null ? task.Str("date") : existing.Str("movedTo") ?? occ;
        var priority = Wants("priority", "a prioridade", op.Priority, PriorityName(task.Int("priority")));
        var notes = Wants("description", "as notas", op.Notes, task.Str("description"));
        var time = Wants("time", "a hora", op.Time, task.Str("time"));
        var move = Wants("date", "a data", op.Date, date);
        if (!string.IsNullOrWhiteSpace(op.Title) && Wants("title", "o título", op.Title, task.Str("title"))) task["title"] = op.Title;
        if (priority) { if (PriorityNumber(op.Priority) is { } n) task["priority"] = n; else task.Remove("priority"); }
        if (notes) Set(task, "description", op.Notes);
        if (time) Set(task, "time", op.Time);
        // Numa rotina, a data editada move só aquela ocorrência.
        if (move && occ is null) { save(task); Move(db, (JsonObject)task.DeepClone(), null, op.Date, occurrence, save); }
        else
        {
            save(task);
            if (move && op.Date is not null) Move(db, task, occ, op.Date, occurrence, save);
        }
    }

    /// <summary>Concluir dá pontos uma vez; desfazer devolve. Mesmas linhas que o site criaria.</summary>
    private static void Points(JsonObject db, TaskOp op, string source, string label, string day, Action<JsonObject> save)
    {
        var entries = All(db, "ledger").Where(l => l.Str("source") == source).ToList();
        var xp = entries.Sum(l => l.Int("xp") ?? 0);
        var points = entries.Sum(l => l.Int("points") ?? 0);
        JsonObject Entry(string text, int x, int p) => new()
        {
            ["id"] = $"xp:{source}:{entries.Count}", ["kind"] = "ledger", ["source"] = source, ["label"] = text,
            ["date"] = day, ["xp"] = x, ["points"] = p, ["createdAt"] = op.At,
        };
        if (op.Value)
        {
            var settings = Get(db, "settings");
            var game = settings?["game"] is not JsonValue g || !g.TryGetValue(out bool on) || on;
            var value = (settings?["rewards"] as JsonObject)?.Int("task") ?? TaskPoints;
            if (game && value > 0 && xp == 0 && points == 0 && string.CompareOrdinal(day, PointsStart) >= 0) save(Entry(label, value, value));
        }
        else if (xp != 0 || points != 0) save(Entry((entries[0].Str("label") ?? label) + " (desfeito)", -xp, -points));
    }

    // ---------- leitura ----------
    private static bool Occurs(JsonObject rule, DateOnly start, DateOnly day)
    {
        if (day < start || (Dates.Parse(rule.Str("until")) is { } until && day > until)) return false;
        var every = Math.Max(1, rule.Int("every") ?? 1);
        var freq = rule.Str("freq");
        if (freq == "day") return (day.DayNumber - start.DayNumber) % every == 0;
        if (freq == "week")
        {
            var days = (rule["weekdays"] as JsonArray)?.Select(n => (int)double.Parse(n!.ToJsonString(), CultureInfo.InvariantCulture)).ToHashSet() ?? [];
            if (days.Count == 0) days.Add((int)start.DayOfWeek);
            var weeks = (day.AddDays(-(int)day.DayOfWeek).DayNumber - start.AddDays(-(int)start.DayOfWeek).DayNumber) / 7;
            return days.Contains((int)day.DayOfWeek) && weeks % every == 0;
        }
        if (day.Day != Math.Min(start.Day, DateTime.DaysInMonth(day.Year, day.Month))) return false;
        if (freq == "month") return ((day.Year - start.Year) * 12 + day.Month - start.Month) % every == 0;
        return freq == "year" && day.Month == start.Month && (day.Year - start.Year) % every == 0;
    }

    /// <summary>Tarefas vivas com as ocorrências entre from e to (tarefas simples sempre entram).</summary>
    public static List<TaskItem> Project(JsonObject db, DateOnly from, DateOnly to)
    {
        var result = new List<TaskItem>();
        var occurrences = All(db, "occurrence").ToLookup(o => o.Str("taskId") ?? "");
        foreach (var t in All(db, "task"))
        {
            var id = t.Str("id");
            var title = t.Str("title");
            var status = t.Str("status");
            if (id is null || title is null || status is "archived" or "cancelled") continue;
            var live = status is "open" or "doing";
            TaskItem Make(DateOnly? d, string? occ, bool done, string? completedAt) => new(
                TaskSource.Juki, id, occ, title, d, t.Str("time"), done, occ is not null, t.Str("area") ?? "Pessoal",
                PriorityName(t.Int("priority")), t.Str("description"), t.Str("createdAt") ?? "", completedAt);

            var date = Dates.Parse(t.Str("date"));
            if (t["rule"] is not JsonObject rule || date is not { } start)
            {
                result.Add(Make(date, null, status == "done", t.Str("doneOn")));
                continue;
            }
            var records = occurrences[id].ToDictionary(o => o.Str("date") ?? "");
            foreach (var o in records.Values)
            {
                var kind = o.Str("status");
                var original = o.Str("date");
                if (kind == "skipped" || (kind != "done" && !live)) continue;
                if (Dates.Parse(o.Str("movedTo") ?? original) is not { } shown || shown < from || shown > to) continue;
                result.Add(Make(shown, original, kind == "done", o.Str("doneOn")));
            }
            if (!live) continue;
            for (var day = from > start ? from : start; day <= to; day = day.AddDays(1))
                if (!records.ContainsKey(Dates.Iso(day)) && Occurs(rule, start, day))
                    result.Add(Make(day, Dates.Iso(day), false, null));
        }
        return result;
    }
}
