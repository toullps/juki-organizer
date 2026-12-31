// Executor de testes sem pacotes externos:  dotnet run --project tests/Lume.Core.Tests
using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Lume.Core;

var failures = 0; var total = 0;
var today = new DateOnly(2026, 12, 31);

void Test(string name, Action body)
{
    total++;
    try { body(); Console.WriteLine("ok    " + name); }
    catch (Exception e) { failures++; Console.WriteLine($"FALHOU {name}: {e.Message}"); }
}
void Eq<T>(T expected, T actual) { if (!EqualityComparer<T>.Default.Equals(expected, actual)) throw new Exception($"esperado {expected}, veio {actual}"); }
string Temp() => Directory.CreateTempSubdirectory("lume-test").FullName;
JsonObject Obj(string json) => (JsonObject)JsonNode.Parse(json)!;
(TaskService Svc, LumeStore Store) Local(string? dir = null)
{
    var store = new LumeStore(dir ?? Temp());
    var juki = new JukiService(store, new Plain(), new HttpClient(new FakeJuki()));
    return (new TaskService(store, juki, () => today), store);
}
Test("falha de conexão diz onde parou, sem dados sensíveis", () =>
{
    Eq("não achei o endereço do servidor (DNS)", ConnectionProblem.Describe(new HttpRequestException(HttpRequestError.NameResolutionError)));
    Eq("falha na conexão segura (TLS)", ConnectionProblem.Describe(new HttpRequestException(HttpRequestError.SecureConnectionError)));
    Eq("a conexão foi recusada ou bloqueada (erro de rede 10013)", ConnectionProblem.Describe(
        new HttpRequestException(HttpRequestError.ConnectionError, "x", new System.Net.Sockets.SocketException(10013))));
    Eq("o servidor não respondeu em 20 segundos", ConnectionProblem.Describe(new TaskCanceledException()));
    Eq("falha de rede (Unknown)", ConnectionProblem.Describe(new HttpRequestException("segredo")));
});


Test("Enter cria uma única tarefa para hoje; 5 tarefas mostram 3 + 'Ver mais 2'", () =>
{
    var (svc, _) = Local();
    svc.Add("Enviar orçamento", today);
    Eq(1, TaskQueries.Today(svc.All(), today, svc.Overlay).Count);
    for (var i = 0; i < 4; i++) svc.Add("t" + i, today);
    var list = TaskQueries.Today(svc.All(), today, svc.Overlay);
    Eq(5, list.Count);
    Eq(2, list.Count - list.Take(3).Count());
    Eq("Enviar orçamento", list[0].Title);
    svc.Add("   ", today);
    Eq(5, svc.All().Count);
});

Test("concluir e desfazer volta à mesma posição; adiar sai de hoje e continua salva", () =>
{
    var dir = Temp();
    var (svc, store) = Local(dir);
    foreach (var n in new[] { "a", "b", "c" }) { svc.Add(n, today); Thread.Sleep(3); }
    var b = TaskQueries.Today(svc.All(), today, svc.Overlay)[1];
    svc.SetDone(b, true);
    Eq(2, TaskQueries.Today(svc.All(), today, svc.Overlay).Count);
    svc.SetDone(b, false);
    Eq("b", TaskQueries.Today(svc.All(), today, svc.Overlay)[1].Title);
    svc.Move(b, today.AddDays(1));
    Eq(2, TaskQueries.Today(svc.All(), today, svc.Overlay).Count);
    store.Dispose();
    var (again, _) = Local(dir);
    Eq(today.AddDays(1), again.All().Single(t => t.Title == "b").Date!.Value);
});

Test("ordem: fixados, depois com horário, depois manual", () =>
{
    var (svc, _) = Local();
    foreach (var n in new[] { "a", "b", "c" }) { svc.Add(n, today); Thread.Sleep(3); }
    var all = svc.All();
    svc.Edit(all.Single(t => t.Title == "c"), "c", today, "09:00", null, null);
    svc.TogglePin(svc.All().Single(t => t.Title == "b"));
    Eq("b,c,a", string.Join(",", TaskQueries.Today(svc.All(), today, svc.Overlay).Select(t => t.Title)));
});

Test("recorrência igual à do Juki (mensal no dia 31, dias da semana, limite de vezes)", () =>
{
    var m = Recurrence.Dates(new DateOnly(2027, 1, 31), Obj("""{"freq":"mensal"}"""), new DateOnly(2027, 1, 1), new DateOnly(2027, 3, 31));
    Eq("2027-01-31,2027-02-28,2027-03-31", string.Join(",", m.Select(Dates.Iso)));
    var w = Recurrence.Dates(new DateOnly(2026, 12, 28), Obj("""{"freq":"dias_semana","weekdays":[1,3]}"""), today, today.AddDays(7));
    Eq("2027-01-04,2027-01-06", string.Join(",", w.Select(Dates.Iso)));
    var v = Recurrence.Dates(today.AddDays(-10), Obj("""{"freq":"diaria","end":{"type":"vezes","count":3}}"""), today.AddDays(-30), today);
    Eq(3, v.Count);
});

Test("concluir uma ocorrência afeta só ela; desfazer restaura a movida", () =>
{
    var doc = Obj("""{"version":1,"tasks":[{"id":"r","title":"Remédio","status":"pendente","date":"2026-12-01","recurrence":{"freq":"diaria"},"occurrences":{"2026-12-30":{"status":"movida","movedTo":"2026-12-31"}}}]}""");
    var items = TaskDocument.Project(doc, TaskSource.Juki, today, today);
    Eq(2, items.Count);
    var moved = items.Single(i => i.Occurrence == "2026-12-30");
    TaskDocument.Apply(doc, TaskOp.Done(moved, true));
    Eq(1, TaskDocument.Project(doc, TaskSource.Juki, today, today).Count(i => !i.Done));
    Eq(1, TaskDocument.Project(doc, TaskSource.Juki, today, today).Count(i => i.Done));
    TaskDocument.Apply(doc, TaskOp.Done(moved, false));
    Eq("movida", doc["tasks"]![0]!["occurrences"]!["2026-12-30"].Str("status"));
});

Test("alterações são idempotentes e não tocam em outros dados", () =>
{
    var doc = Obj("""{"version":1,"medications":[{"id":"m1","x":1.5}],"campoNovo":true,"tasks":[{"id":"a","title":"A","status":"pendente","extra":"fica"}]}""");
    var item = TaskDocument.Project(doc, TaskSource.Juki, today, today).Single();
    var done = TaskOp.Done(item, true);
    Eq(true, TaskDocument.Apply(doc, done));
    Eq(false, TaskDocument.Apply(doc, done));
    var add = TaskOp.Add("nova", today);
    Eq(true, TaskDocument.Apply(doc, add));
    Eq(false, TaskDocument.Apply(doc, add));
    Eq("""[{"id":"m1","x":1.5}]""", doc["medications"]!.ToJsonString());
    Eq(true, doc.Bool("campoNovo"));
    Eq("fica", doc["tasks"]![1].Str("extra"));
});

Test("dados de exemplo do Juki não aparecem; atrasadas de rotina não acumulam", () =>
{
    var doc = Obj("""{"version":1,"tasks":[{"id":"d","title":"Fictícia","status":"pendente","date":"2026-12-31","demo":true},{"id":"r","title":"R","status":"pendente","date":"2026-12-01","recurrence":{"freq":"diaria"}}]}""");
    var all = TaskDocument.Project(doc, TaskSource.Juki, today.AddDays(-30), today);
    Eq(false, all.Any(t => t.Title == "Fictícia"));
    Eq(1, TaskQueries.Overdue(all, today, new()).Count);
});

Test("Juki: sincroniza, grava só a tarefa e reaplica depois de um conflito", () =>
{
    var store = new LumeStore(Temp());
    var fake = new FakeJuki();
    var juki = new JukiService(store, new Plain(), new HttpClient(fake));
    var svc = new TaskService(store, juki, () => today);
    juki.SignInAsync("a@b.c", "senha").Wait();
    Eq(JukiStatus.Synced, juki.Status);
    Eq("Do site", svc.All().Single().Title);

    fake.ConflictOnce = true; // outro aparelho grava no meio
    store.Enqueue(TaskOp.Add("Do Lume", today));
    juki.SyncAsync().Wait();
    Eq(JukiStatus.Synced, juki.Status);
    Eq(3, fake.Data["tasks"]!.AsArray().Count);
    Eq("intacto", fake.Data.Str("outraArea"));
    Eq(0, store.Pending().Count);
    Eq(true, Directory.GetFiles(Path.Combine(store.Folder, "recuperacao")).Length > 0);
});

Test("Juki offline: a mudança fica na fila e aparece na tela; depois é enviada", () =>
{
    var store = new LumeStore(Temp());
    var fake = new FakeJuki();
    var juki = new JukiService(store, new Plain(), new HttpClient(fake));
    var svc = new TaskService(store, juki, () => today);
    juki.SignInAsync("a@b.c", "senha").Wait();
    fake.Offline = true;
    svc.SetDone(svc.All().Single(), true);
    juki.SyncAsync().Wait();
    Eq(JukiStatus.Offline, juki.Status);
    Eq(true, svc.All().Single().Done);
    Eq(1, store.Pending().Count);
    fake.Offline = false;
    juki.SyncAsync().Wait();
    Eq(0, store.Pending().Count);
    Eq("concluida", fake.Data["tasks"]![0].Str("status"));
});

Test("Juki com formato desconhecido: não grava nada", () =>
{
    var store = new LumeStore(Temp());
    var fake = new FakeJuki();
    fake.Data["version"] = 2;
    var juki = new JukiService(store, new Plain(), new HttpClient(fake));
    store.Enqueue(TaskOp.Add("x", today));
    juki.SignInAsync("a@b.c", "senha").Wait();
    Eq(JukiStatus.Error, juki.Status);
    Eq(0, fake.Writes);
    Eq(1, store.Pending().Count);
});

Test("preferências corrompidas voltam da cópia íntegra", () =>
{
    var dir = Temp();
    var file = new SettingsFile(dir);
    var s = new AppSettings { RightSide = true };
    file.Save(s); file.Save(s);
    File.WriteAllText(Path.Combine(dir, "preferencias.json"), "{quebrado");
    var again = new SettingsFile(dir);
    Eq(true, again.Load().RightSide);
    Eq(true, again.Recovered);
});

Test("layout: monitor desconectado usa o principal sem apagar a posição; escala 150%", () =>
{
    var main = new MonitorArea("1", new Box(0, 0, 1920, 1032), 1.5, true);
    var p = new Placement { Monitor = "2", H = HAlign.Right, X = 48, Y = 64 };
    var box = LayoutMath.Resolve(p, [main], 216, 248);
    Eq(1920.0 - 216 * 1.5 - 48 * 1.5, box.X);
    Eq("2", p.Monitor);
    var copy = p.Clone();
    LayoutMath.Capture(copy, box, [main]);
    Eq(48.0, copy.X); Eq(HAlign.Right, copy.H);
    var huge = LayoutMath.Resolve(new Placement { X = 5000, Y = 5000 }, [main], 340, 136);
    Eq(true, huge.Right <= 1920 && huge.Bottom <= 1032);
});

Test("layout: encaixe a até 6 unidades e grade de 8", () =>
{
    var m = new MonitorArea("1", new Box(0, 0, 1920, 1080), 1, true);
    Eq(56.0, LayoutMath.Snap(new Box(60, 300, 100, 50), [new Box(56, 52, 340, 136)], m, false).X);
    Eq(104.0, LayoutMath.Snap(new Box(101, 300, 100, 50), [], m, true).X);
});

Test("foco: conta pelo instante de término e avisa uma vez só após suspensão", () =>
{
    var now = new DateTime(2027, 1, 1, 0, 0, 0, DateTimeKind.Utc);
    var f = new FocusTimer(() => now);
    f.Start(TimeSpan.FromMinutes(10));
    f.Pause(); now = now.AddHours(1); Eq(10.0, f.Remaining.TotalMinutes);
    f.Resume(); now = now.AddHours(2);
    Eq(true, f.Tick()); Eq(false, f.Tick());
});

Test("música: prefere o Spotify tocando e respeita a escolha", () =>
{
    MediaCandidate[] s = [new("chrome.exe", true), new("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", true)];
    Eq(1, MediaPick.Choose(s, null, 0));
    Eq(0, MediaPick.Choose(s, "chrome.exe", 1));
    Eq(1, MediaPick.Choose(s, "fechado.exe", 0));
    Eq(0, MediaPick.Choose([new("chrome.exe", true), new("Spotify.exe", false)], null, 0));
    Eq(1, MediaPick.Choose([new("chrome.exe", false), new("Spotify.exe", false)], null, 0));
    Eq(-1, MediaPick.Choose([], null, -1));
    Eq("Spotify", MediaPick.Name(s[1].AppId));
    Eq("Edge", MediaPick.Name("MSEdge"));
});

Test("música: o tempo anda só tocando e não passa do fim", () =>
{
    var t = DateTimeOffset.UnixEpoch;
    var ten = TimeSpan.FromSeconds(10);
    var length = TimeSpan.FromSeconds(60);
    Eq(15.0, MediaPick.Position(ten, t, t.AddSeconds(5), true, length).TotalSeconds);
    Eq(10.0, MediaPick.Position(ten, t, t.AddSeconds(5), false, length).TotalSeconds);
    Eq(60.0, MediaPick.Position(ten, t, t.AddHours(1), true, length).TotalSeconds);
});

Test("dock: onda suave, sem sobrepor ícones", () =>
{
    Eq(1.5, DockWave.Scale(0, 100, 1.5));
    Eq(1.0, DockWave.Scale(100, 100, 1.5));
    double[] widths = [50, 50, 50, 50, 50];
    var scales = widths.Select((w, i) => DockWave.Scale(125 - (i * 50 + 25), 120, 1.5)).ToArray();
    var off = DockWave.Offsets(widths, scales, 125);
    Eq(true, Math.Abs(off[2]) < 0.001);
    for (var i = 0; i < 4; i++)
        Eq(true, (i * 50 + 75 + off[i + 1]) - (i * 50 + 25 + off[i]) >= 25 * (scales[i] + scales[i + 1]) - 0.001);
});

Test("editar não passa por cima do que mudou no site", () =>
{
    var doc = Obj("""{"version":1,"tasks":[{"id":"a","title":"A","status":"pendente","priority":"baixa"}]}""");
    var seen = TaskDocument.Project(doc, TaskSource.Juki, today, today).Single();
    var edit = TaskOp.Edit(seen, "A nova", null, null, "alta", null);
    doc["tasks"]![0]!["priority"] = "media";
    var conflicts = new List<string>();
    TaskDocument.Apply(doc, edit, conflicts);
    Eq("A nova", doc["tasks"]![0].Str("title"));
    Eq("media", doc["tasks"]![0].Str("priority"));
    Eq(1, conflicts.Count);
});

Test("tarefa repetida criada no Lume segue o formato do Juki", () =>
{
    var doc = TaskDocument.Empty();
    TaskDocument.Apply(doc, TaskOp.Add("Academia", today, "dias_uteis"));
    Eq("dias_semana", doc["tasks"]![0]!["recurrence"].Str("freq"));
    Eq(5, doc["tasks"]![0]!["recurrence"]!["weekdays"]!.AsArray().Count);
    Eq(true, TaskDocument.Project(doc, TaskSource.Juki, today, today.AddDays(7)).Count >= 5);
});

Test("avisos: só conversas, mais novos primeiro", () =>
{
    var t = DateTimeOffset.UnixEpoch;
    var list = AlertFilter.Recent([new(1, "Banco", "código", "123", t.AddHours(9)), new(2, "Discord", "a", "b", t), new(3, "WhatsApp", "c", "d", t.AddHours(1))]);
    Eq(2, list.Count);
    Eq("WhatsApp", list[0].App);
});

Console.WriteLine($"\n{total - failures}/{total} testes passaram.");
return failures == 0 ? 0 : 1;

sealed class Plain : ISecretProtector
{
    public string Protect(string plain) => plain;
    public string? Unprotect(string cipher) => cipher;
}

/// <summary>Imita o Supabase do Juki (login, leitura e save_app_state).</summary>
sealed class FakeJuki : HttpMessageHandler
{
    public JsonObject Data = (JsonObject)JsonNode.Parse("""{"version":1,"outraArea":"intacto","tasks":[{"id":"s1","title":"Do site","status":"pendente","date":"2026-12-31"}]}""")!;
    public long Rev = 7;
    public int Writes;
    public bool Offline, ConflictOnce;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct)
    {
        if (Offline) throw new HttpRequestException("offline");
        var path = req.RequestUri!.AbsolutePath;
        if (path.EndsWith("/token")) return Reply("""{"access_token":"a","refresh_token":"r","expires_in":3600,"user":{"id":"u1"}}""");
        if (path.EndsWith("/app_state")) return Reply(new JsonArray(new JsonObject { ["data"] = Data.DeepClone(), ["rev"] = Rev }).ToJsonString());
        var body = JsonNode.Parse(await req.Content!.ReadAsStringAsync(ct))!;
        if (ConflictOnce)
        {
            ConflictOnce = false;
            Rev++;
            Data["tasks"]!.AsArray().Add(JsonNode.Parse("""{"id":"c1","title":"Do celular","status":"pendente"}"""));
            return Reply("""{"code":"P0001","message":"conflito"}""", HttpStatusCode.BadRequest);
        }
        if (body["p_base_rev"]!.GetValue<long>() != Rev) return Reply("""{"message":"conflito"}""", HttpStatusCode.BadRequest);
        Data = (JsonObject)body["p_data"]!.DeepClone(); Rev++; Writes++;
        return Reply("[]");
    }

    private static HttpResponseMessage Reply(string json, HttpStatusCode code = HttpStatusCode.OK) =>
        new(code) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
}
