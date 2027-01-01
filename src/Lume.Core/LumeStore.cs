using System.Text.Json;
using System.Text.Json.Nodes;

namespace Lume.Core;

/// <summary>Banco local: tarefas deste PC, cópia do Juki, fila offline e ajustes das tarefas.</summary>
public sealed class LumeStore : IDisposable
{
    private readonly Sqlite _db;
    private readonly object _gate = new();
    public string Folder { get; }

    public LumeStore(string folder)
    {
        Folder = folder;
        Directory.CreateDirectory(folder);
        _db = new Sqlite(Path.Combine(folder, "lume.db"));
        _db.Exec("CREATE TABLE IF NOT EXISTS doc(name TEXT PRIMARY KEY, json TEXT NOT NULL)");
        _db.Exec("CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, op TEXT NOT NULL)");
        _db.Exec("CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)");
        _db.Exec("PRAGMA user_version=1");
    }

    private JsonObject? Doc(string name)
    {
        var rows = _db.Query("SELECT json FROM doc WHERE name=?", name);
        return rows.Count == 0 ? null : JsonNode.Parse(rows[0][0]!) as JsonObject;
    }
    private void SaveDoc(string name, JsonObject doc) => _db.Exec("INSERT OR REPLACE INTO doc(name,json) VALUES(?,?)", name, doc.ToJsonString());

    public JsonObject LocalDoc() { lock (_gate) return Doc("local") ?? TaskDocument.Empty(); }

    public void ApplyLocal(TaskOp op)
    {
        lock (_gate) _db.Transaction(() =>
        {
            var doc = Doc("local") ?? TaskDocument.Empty();
            if (TaskDocument.Apply(doc, op)) SaveDoc("local", doc);
        });
    }

    /// <summary>Registros do Juki como estão na nuvem (id → registro).</summary>
    public JsonObject JukiCache() { lock (_gate) return Doc("juki-records") ?? new JsonObject(); }

    public void SaveJukiCache(JsonObject records, long rev)
    {
        lock (_gate) _db.Transaction(() =>
        {
            SaveDoc("juki-records", records);
            _db.Exec("INSERT OR REPLACE INTO meta(key,value) VALUES('juki.rev',?)", rev.ToString());
        });
    }

    /// <summary>Cópia do Juki já com o que ainda não foi enviado.</summary>
    public JsonObject? JukiView()
    {
        lock (_gate)
        {
            var doc = Doc("juki-records") ?? new JsonObject();
            var changed = new HashSet<string>();
            foreach (var (_, op) in Pending()) JukiRecords.Apply(doc, op, changed);
            return doc;
        }
    }

    public void Enqueue(TaskOp op) { lock (_gate) _db.Exec("INSERT INTO outbox(op) VALUES(?)", JsonSerializer.Serialize(op)); }

    public List<(long Id, TaskOp Op)> Pending()
    {
        lock (_gate) return _db.Query("SELECT id, op FROM outbox ORDER BY id")
            .Select(r => (long.Parse(r[0]!), JsonSerializer.Deserialize<TaskOp>(r[1]!)!)).ToList();
    }

    public void CommitSync(JsonObject remote, IEnumerable<long> sentIds)
    {
        lock (_gate) _db.Transaction(() =>
        {
            SaveDoc("juki-records", remote);
            foreach (var id in sentIds) _db.Exec("DELETE FROM outbox WHERE id=?", id.ToString());
        });
    }

    public void ForgetJuki()
    {
        lock (_gate) _db.Transaction(() =>
        {
            _db.Exec("DELETE FROM doc WHERE name IN ('juki', 'juki-records')");
            _db.Exec("DELETE FROM outbox");
            _db.Exec("DELETE FROM meta WHERE key IN ('juki.lastsync', 'juki.notice', 'juki.rev')");
        });
    }

    public string? GetMeta(string key) { lock (_gate) return _db.Query("SELECT value FROM meta WHERE key=?", key).FirstOrDefault()?[0]; }
    public void SetMeta(string key, string? value)
    {
        lock (_gate)
        {
            if (value is null) _db.Exec("DELETE FROM meta WHERE key=?", key);
            else _db.Exec("INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)", key, value);
        }
    }

    public TaskOverlay Overlay()
    {
        try { return JsonSerializer.Deserialize<TaskOverlay>(GetMeta("overlay") ?? "{}") ?? new(); }
        catch (JsonException) { return new(); }
    }
    public void SaveOverlay(TaskOverlay o) => SetMeta("overlay", JsonSerializer.Serialize(o));

    /// <summary>Guarda as últimas 10 versões do Juki antes de cada gravação.</summary>
    public void BackupRemote(long rev, JsonObject data)
    {
        var dir = Path.Combine(Folder, "recuperacao");
        Directory.CreateDirectory(dir);
        File.WriteAllText(Path.Combine(dir, $"juki-{DateTime.Now:yyyyMMdd-HHmmss}-rev{rev}.json"), data.ToJsonString());
        foreach (var old in new DirectoryInfo(dir).GetFiles("juki-*.json").OrderByDescending(f => f.Name).Skip(10)) old.Delete();
    }

    public void Dispose() => _db.Dispose();
}
