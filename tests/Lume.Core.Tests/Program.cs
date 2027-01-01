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

(LumeStore Store, FakeJuki Fake, JukiService Juki, TaskService Svc) Connected(params string[] records)
{
    var store = new LumeStore(Temp());
    var fake = new FakeJuki();
    foreach (var r in records) fake.Put(Obj(r));
    var juki = new JukiService(store, new Plain(), new HttpClient(fake));
    var svc = new TaskService(store, juki, () => today);
    juki.SignInAsync("a@b.c", "senha").Wait();
    return (store, fake, juki, svc);
}
var iso = Dates.Iso(today);
string Task_(string id, string title, string extra = "") =>
    $$"""{"id":"{{id}}","kind":"task","status":"open","title":"{{title}}","date":"{{iso}}","createdAt":"2026-12-01T10:00:00.000Z","updatedAt":"2026-12-01T10:00:00.000Z"{{extra}}}""";

Test("Juki: baixa as tarefas, envia só o que mudou e mantém campos do site", () =>
{
    var (store, fake, juki, svc) = Connected(Task_("s1", "Do site", ""","area":"Casa","steps":[{"id":"e","title":"x","done":false}]"""),
        Task_("x", "Apagada", ""","deletedAt":"2026-12-02T10:00:00.000Z" """),
        """{"id":"n1","kind":"note","text":"nota","createdAt":"","updatedAt":"2026-12-01T10:00:00.000Z"}""");
    Eq(JukiStatus.Synced, juki.Status);
    Eq("Do site", svc.All().Single().Title);
    var writes = fake.Writes;
    var t = svc.All().Single();
    svc.Edit(t, "Renomeada", t.Date, "09:30", "alta", null);
    juki.SyncAsync().Wait();
    var r = fake.Data("s1");
    Eq("Renomeada", r.Str("title"));
    Eq("09:30", r.Str("time"));
    Eq(1, r.Int("priority"));
    Eq("Casa", r.Str("area"));
    Eq(1, r["steps"]!.AsArray().Count);
    Eq(writes + 1, fake.Writes);
    Eq(1, fake.LastPush);
    Eq(true, Directory.GetFiles(Path.Combine(store.Folder, "recuperacao")).Length > 0);
});

Test("Juki: tarefa nova com repetição usa o formato do site", () =>
{
    var (_, fake, juki, svc) = Connected();
    svc.Add("Academia", today, "dias_uteis");
    juki.SyncAsync().Wait();
    var r = fake.All().Single(x => x.Str("kind") == "task");
    Eq("open", r.Str("status"));
    Eq("week", r["rule"].Str("freq"));
    Eq(1, r["rule"].Int("every"));
    Eq(5, r["rule"]!["weekdays"]!.AsArray().Count);
});

Test("Juki: concluir dá os pontos uma vez e desfazer devolve", () =>
{
    var day = new DateOnly(2027, 1, 4);
    var (store, fake, juki, _) = Connected("""{"id":"s1","kind":"task","status":"open","title":"T","date":"2027-01-04","createdAt":"2026-12-01T10:00:00.000Z","updatedAt":"2026-12-01T10:00:00.000Z"}""");
    var svc = new TaskService(store, juki, () => day);
    var done = TaskOp.Done(svc.All().Single(), true) with { At = "2027-01-04T12:00:00.000Z" };
    store.Enqueue(done); store.Enqueue(done);
    juki.SyncAsync().Wait();
    Eq("done", fake.Data("s1").Str("status"));
    Eq("2027-01-04", fake.Data("s1").Str("doneOn"));
    Eq(10, fake.All().Where(x => x.Str("kind") == "ledger").Sum(x => x.Int("points") ?? 0));
    store.Enqueue(TaskOp.Done(svc.All().Single(), false) with { At = "2027-01-04T12:05:00.000Z" });
    juki.SyncAsync().Wait();
    Eq("open", fake.Data("s1").Str("status"));
    Eq(0, fake.All().Where(x => x.Str("kind") == "ledger").Sum(x => x.Int("points") ?? 0));
});

Test("Juki: ocorrência de rotina vira registro próprio; mover também", () =>
{
    var (_, fake, juki, svc) = Connected(Task_("r", "Rotina", ""","rule":{"freq":"day","every":1}"""));
    var first = svc.All().Single(x => x.Date == today);
    svc.SetDone(first, true);
    var second = svc.All().Single(x => x.Date == today.AddDays(1));
    svc.Move(second, today.AddDays(3));
    juki.SyncAsync().Wait();
    Eq("done", fake.Data($"occ:r:{iso}").Str("status"));
    Eq(Dates.Iso(today.AddDays(3)), fake.Data($"occ:r:{Dates.Iso(today.AddDays(1))}").Str("movedTo"));
    Eq("open", fake.Data("r").Str("status"));
    Eq(true, svc.All().Single(x => x.Date == today).Done);
    Eq(2, svc.All().Count(x => x.Date == today.AddDays(3)));
});

Test("Juki offline: a mudança fica na fila e aparece na tela; depois é enviada", () =>
{
    var (store, fake, juki, svc) = Connected(Task_("s1", "Do site"));
    fake.Offline = true;
    svc.SetDone(svc.All().Single(), true);
    juki.SyncAsync().Wait();
    Eq(JukiStatus.Offline, juki.Status);
    Eq(true, svc.All().Single().Done);
    Eq(1, store.Pending().Count);
    fake.Offline = false;
    juki.SyncAsync().Wait();
    Eq(0, store.Pending().Count);
    Eq("done", fake.Data("s1").Str("status"));
});

Test("Juki: tarefa apagada no site não volta; só baixa o que é novo", () =>
{
    var (store, fake, juki, svc) = Connected(Task_("s1", "Vai sumir"));
    var t = svc.All().Single();
    var gone = fake.Data("s1"); gone["deletedAt"] = "2027-01-01T00:00:00.000Z"; gone["updatedAt"] = "2027-01-01T00:00:00.000Z"; fake.Put(gone);
    svc.SetDone(t, true);
    juki.SyncAsync().Wait();
    Eq(0, svc.All().Count);
    Eq(0, fake.Writes);
    Eq(0, store.Pending().Count);
    Eq(true, fake.LastSince > 0);
});

Test("Juki: servidor sem a tabela mostra erro e não perde a fila", () =>
{
    var store = new LumeStore(Temp());
    var fake = new FakeJuki { Broken = true };
    var juki = new JukiService(store, new Plain(), new HttpClient(fake));
    store.Enqueue(TaskOp.Add("x", today));
    juki.SignInAsync("a@b.c", "senha").Wait();
    Eq(JukiStatus.Error, juki.Status);
    Eq(1, store.Pending().Count);
});

Test("Juki: edição no site no meio do envio não faz a mudança do Lume se perder", () =>
{
    var (store, fake, juki, svc) = Connected(Task_("s1", "Do site"));
    fake.BeforePush = () =>
    {
        var other = fake.Data("s1");
        other["title"] = "Renomeada no celular";
        other["updatedAt"] = "2099-01-01T00:00:00.000Z"; // mais nova que a do Lume: o servidor recusa a do Lume
        fake.Put(other);
    };
    svc.SetDone(svc.All().Single(), true);
    juki.SyncAsync().Wait();
    Eq("done", fake.Data("s1")["status"]!.GetValue<string>());
    Eq("Renomeada no celular", fake.Data("s1")["title"]!.GetValue<string>());
    Eq(0, store.Pending().Count);
    Eq(true, svc.All().Single().Done);
});

Test("tempo real: atualiza ao assinar e a cada aviso, e reconecta se cair", () =>
{
    var probe = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0);
    probe.Start();
    var port = ((System.Net.IPEndPoint)probe.LocalEndpoint).Port;
    probe.Stop();
    using var server = new HttpListener();
    server.Prefixes.Add($"http://127.0.0.1:{port}/");
    server.Start();
    var updates = 0;
    var joins = new List<JsonObject>();
    using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(15));
    var live = new JukiLive(new Uri($"ws://127.0.0.1:{port}/"), _ => Task.FromResult<(string, string)?>(("tok", "u1")),
        () => { Interlocked.Increment(ref updates); return Task.CompletedTask; }, TimeSpan.FromMilliseconds(100));
    var running = live.RunAsync(stop.Token);

    async Task<System.Net.WebSockets.WebSocket> Accept()
    {
        var context = await server.GetContextAsync().WaitAsync(stop.Token);
        var ws = (await context.AcceptWebSocketAsync(null)).WebSocket;
        var buffer = new byte[8192];
        var read = await ws.ReceiveAsync(buffer, stop.Token);
        joins.Add(Obj(Encoding.UTF8.GetString(buffer, 0, read.Count)));
        return ws;
    }
    Task Send(System.Net.WebSockets.WebSocket ws, string json) =>
        ws.SendAsync(Encoding.UTF8.GetBytes(json), System.Net.WebSockets.WebSocketMessageType.Text, true, stop.Token);
    async Task Until(Func<bool> ok) { while (!ok()) await Task.Delay(20, stop.Token); }

    Task.Run(async () =>
    {
        var first = await Accept();
        await Send(first, """{"topic":"realtime:lume","event":"system","payload":{"status":"ok","extension":"postgres_changes"},"ref":null}""");
        await Until(() => updates == 1 && live.Subscribed);
        await Send(first, """{"topic":"realtime:lume","event":"postgres_changes","payload":{"data":{"type":"UPDATE"}},"ref":null}""");
        await Until(() => updates == 2);
        await first.CloseOutputAsync(System.Net.WebSockets.WebSocketCloseStatus.EndpointUnavailable, "queda", stop.Token); // o servidor derruba
        var second = await Accept();
        await Send(second, """{"topic":"realtime:lume","event":"system","payload":{"status":"ok","extension":"postgres_changes"},"ref":null}""");
        await Until(() => updates == 3);
        await Send(second, """{"topic":"realtime:lume","event":"system","payload":{"status":"error","extension":"postgres_changes"},"ref":null}""");
        await Until(() => !live.Subscribed);
    }).ContinueWith(t => { if (!t.IsCompletedSuccessfully) throw new Exception($"parou com {joins.Count} conexões, {updates} atualizações, assinado={live.Subscribed}, cliente={running.Status}: {t.Exception?.InnerException?.Message}"); }).GetAwaiter().GetResult();

    Eq("phx_join", joins[0]["event"]!.GetValue<string>());
    Eq("tok", joins[0]["payload"]!["access_token"]!.GetValue<string>());
    var filter = joins[0]["payload"]!["config"]!["postgres_changes"]![0]!;
    Eq("records", filter["table"]!.GetValue<string>());
    Eq("user_id=eq.u1", filter["filter"]!.GetValue<string>());
    Eq(2, joins.Count);
    stop.Cancel();
    running.Wait(3000);
});

Test("temas: texto legível em todos os looks, claro e escuro", () =>
{
    Eq("rosa,perola,baunilha,lavanda,ceu,jardim,lago,meianoite", string.Join(",", Looks.All.Select(l => l.Id)));
    foreach (var look in Looks.All)
        foreach (var (p, mode) in new[] { (look.Light, "claro"), (look.Dark, "escuro") })
            foreach (var behind in new[] { "#000000", "#FFFFFF" })
            {
                var panel = Looks.Over(p.Panel, behind);
                foreach (var (name, color) in new[] { ("texto", p.Text), ("texto 2", p.Text2), ("destaque", p.Accent) })
                    if (Looks.Contrast(color, panel) < 4.5) throw new Exception($"{look.Id} {mode} {name} sobre {behind}: {Looks.Contrast(color, panel):0.00}");
                if (Looks.Contrast(p.OnAccent, p.Accent) < 4.5) throw new Exception($"{look.Id} {mode} botão: {Looks.Contrast(p.OnAccent, p.Accent):0.00}");
            }
    Eq(false, Looks.IsDark("auto", new DateTime(2027, 1, 1, 12, 0, 0)));
    Eq(true, Looks.IsDark("auto", new DateTime(2027, 1, 1, 22, 0, 0)));
});

Test("mola: um rebote pequeno, assenta rápido e muda de destino sem saltar", () =>
{
    var s = new Spring(1);
    s.Target = 2;
    double peak = 1, t = 0;
    while (!s.Step(1.0 / 60, true) && t < 2) { peak = Math.Max(peak, s.Value); t += 1.0 / 60; }
    if (peak is < 2.02 or > 2.05) throw new Exception($"pico {peak}");
    if (t > 0.45) throw new Exception($"demorou {t}");
    s.Target = 1; s.Step(0.05, true);
    var before = s.Value;
    s.Target = 2; s.Step(0.001, true);
    if (Math.Abs(s.Value - before) > 0.02) throw new Exception("saltou");
    var calm = new Spring(0) { Target = 1 };
    for (var i = 0; i < 120; i++) { calm.Step(1.0 / 60, false); if (calm.Value > 1.0005) throw new Exception("passou sem rebote ligado"); }
    Eq(0d, Spring.Progress(0));
    Eq(1d, Spring.Progress(1));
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

Test("arquivos: histórico, seleção e falhas com pastas fictícias", () =>
{
    var nav = new FilesNavigation((path, _) => path switch
    {
        @"C:\privada" => throw new UnauthorizedAccessException(),
        @"Z:\" => throw new DriveNotFoundException(),
        _ => Task.FromResult(new List<FileRow>())
    });
    Eq(true, nav.Navigate(@"C:\").GetAwaiter().GetResult());
    nav.Remember(@"C:\Férias", 24);
    Eq(true, nav.Navigate(@"C:\Férias\").GetAwaiter().GetResult());
    Eq(false, nav.Navigate(@"C:\privada").GetAwaiter().GetResult());
    Eq(@"C:\Férias", nav.Current!.Path);
    Eq(true, nav.Navigate(null, -1).GetAwaiter().GetResult());
    Eq(24d, nav.Current!.Offset);
    Eq(@"C:\Férias", nav.Current.Selection);
    Eq(false, nav.Navigate(@"Z:\").GetAwaiter().GetResult());
    Eq(true, nav.CanForward);
    Eq(true, nav.Navigate(null, 1).GetAwaiter().GetResult());
    Eq(true, nav.Navigate(null, -1).GetAwaiter().GetResult());
    Eq(true, nav.Navigate(@"C:\Outra").GetAwaiter().GetResult());
    Eq(false, nav.CanForward);
    Eq(false, nav.Navigate("relativo").GetAwaiter().GetResult());
});

Test("arquivos: leitura antiga não substitui a pasta atual", () =>
{
    var pending = new TaskCompletionSource<List<FileRow>>();
    CancellationToken token = default;
    var nav = new FilesNavigation((path, ct) =>
    {
        if (path == @"C:\lenta") { token = ct; return pending.Task; }
        return Task.FromResult(Enumerable.Range(0, 5000).Select(i =>
            new FileRow($@"C:\rápida\{i} — {new string('a', 100)}.txt", false, 10, DateTime.UnixEpoch)).ToList());
    });
    var slow = nav.Navigate(@"C:\lenta");
    Eq(true, nav.Navigate(@"C:\rápida").GetAwaiter().GetResult());
    Eq(true, token.IsCancellationRequested);
    pending.SetResult([]);
    Eq(false, slow.GetAwaiter().GetResult());
    Eq(5000, nav.Rows.Count);
    Eq("TXT", nav.Rows[0].Kind);
    Eq(false, nav.CanBack);
});

Test("arquivos: navegar à direita preserva pasta, seleção e histórico à esquerda", () =>
{
    static Task<List<FileRow>> ReadFake(string path, CancellationToken _) =>
        Task.FromResult(new List<FileRow> { new(Path.Combine(path, "Álbum"), true, null, DateTime.UnixEpoch) });
    var left = new FilesNavigation(ReadFake);
    var right = new FilesNavigation(ReadFake);
    Eq(true, left.Navigate(@"C:\Downloads").GetAwaiter().GetResult());
    left.Remember(left.Rows[0].FullName, 21);
    Eq(true, right.Navigate(left.Rows[0].FullName).GetAwaiter().GetResult());
    Eq(true, right.Navigate(@"C:\Fotos").GetAwaiter().GetResult());
    Eq(true, right.Navigate(null, -1).GetAwaiter().GetResult());
    Eq(@"C:\Downloads\Álbum", right.Current!.Path);
    Eq(@"C:\Downloads", left.Current!.Path);
    Eq(@"C:\Downloads\Álbum", left.Current.Selection);
    Eq(21d, left.Current.Offset);
    Eq(false, left.CanForward);
    Eq(true, right.CanForward);
});

Test("arquivos: largura dos blocos reserva rolagem e permite quatro fotos", () =>
{
    Eq(111d, FilesLayout.TileWidth(500, 17));
    foreach (var width in new[] { 202d, 250, 354, 448, 500, 1024, 1380 })
    {
        var tile = FilesLayout.TileWidth(width, 17);
        if (tile < 78 || Math.Max(1, Math.Floor((width - 23) / 106)) * (tile + 8) > width - 23)
            throw new Exception($"Grade excedeu o painel de {width}");
    }
});

Test("arquivos: ícones de fotos, vídeos e pastas com extensão", () =>
{
    static FileRow Row(string name, bool folder = false) => new(name, folder, null, DateTime.UnixEpoch);
    Eq(Row("fotos", true).Glyph, Row("viagem.jpg", true).Glyph);
    Eq(Row("sol.jpg").Glyph, Row("noite.PNG").Glyph);
    Eq(false, Row("sol.jpg").Glyph == Row("lago.mp4").Glyph);
});

Test("vidro: degradê legível sem compositor e modo sólido opaco", () =>
{
    foreach (var look in Looks.All)
    foreach (var palette in new[] { look.Light, look.Dark })
    {
        var glass = Looks.Glass(palette, false, false);
        var frost = Looks.Glass(palette, false, true);
        Eq(9, frost.Top.Length);
        Eq(9, frost.Bottom.Length);
        foreach (var stop in new[] { glass.Top, glass.Bottom })
        foreach (var behind in new[] { "#FFFFFF", "#000000" })
        foreach (var color in new[] { palette.Text, palette.Text2, palette.Accent })
            if (Looks.Contrast(color, Looks.Over(stop, behind)) < 4.5)
                throw new Exception($"Contraste insuficiente em {look.Id}: {color} sobre {stop}");
        foreach (var enabled in new[] { true, false })
        {
            var opaque = Looks.Glass(palette, true, enabled);
            Eq("#" + palette.Panel[^6..], opaque.Top);
            Eq(opaque.Top, opaque.Bottom);
        }
    }
});

Test("letras: tempos, verso atual, próximo e trecho sem canto", () =>
{
    var lines = Lyrics.Parse("[ar:x]\n[00:12.50]primeiro\n[00:20.00][01:00.00]refrão\n[00:30.00]");
    Eq(4, lines.Count);
    Eq(("♪", "primeiro"), Lyrics.At(lines, TimeSpan.FromSeconds(1)));
    Eq(("primeiro", "refrão"), Lyrics.At(lines, TimeSpan.FromSeconds(12.5)));
    Eq(("♪", "refrão"), Lyrics.At(lines, TimeSpan.FromSeconds(31)));
    Eq(("", ""), Lyrics.At([], TimeSpan.Zero));
});

Test("letras: só a duração próxima serve e vídeo longo não é consultado", () =>
{
    var json = """[{"duration":100,"syncedLyrics":"[00:01.00]outra"},{"duration":181,"syncedLyrics":"[00:01.00]certa"},{"duration":180,"syncedLyrics":null}]""";
    Eq("certa", Lyrics.Pick(json, TimeSpan.FromSeconds(180))[0].Text);
    Eq(0, Lyrics.Pick(json, TimeSpan.FromSeconds(140)).Count);
    Eq(false, Lyrics.Worth("Aula", "Canal", TimeSpan.FromMinutes(40)));
    Eq(true, Lyrics.Worth("Faixa", "Artista", TimeSpan.FromMinutes(3)));
});

Test("widgets: água zera no dia seguinte, hábitos e contagem", () =>
{
    var desk = new DeskData();
    var day = new DateOnly(2026, 12, 31);
    desk.AddCup(day, 3); desk.AddCup(day, 20);
    Eq(8, desk.CupsOn(day));
    Eq(0, desk.CupsOn(day.AddDays(1)));
    desk.Toggle(desk.Habits[0], day);
    Eq(1, desk.Habits[0].Days.Count);
    desk.Toggle(desk.Habits[0], day);
    Eq(0, desk.Habits[0].Days.Count);
    Eq(new DateOnly(2026, 12, 28), DeskData.Monday(day));
    desk.CountdownDate = "2027-01-24";
    Eq(24, desk.DaysLeft(day)!.Value);
});

Test("widgets: fase da lua e relógio pontilhado", () =>
{
    Eq("Lua nova", Moon.Name(Moon.Phase(new DateTime(2000, 1, 6, 18, 14, 0, DateTimeKind.Utc))));
    Eq("Lua cheia", Moon.Name(Moon.Phase(new DateTime(2000, 1, 21, 5, 0, 0, DateTimeKind.Utc))));
    var (dots, width) = DotFont.Layout("11:11");
    Eq(true, dots.Count > 30 && dots.All(d => d.X < width && d.Y < 7));
});

Test("widgets: alinhar abre nova coluna quando não cabe", () =>
{
    var places = LayoutMath.Columns([(200, 300), (180, 300), (200, 300)], 800);
    Eq((56d, 52d), places[0]);
    Eq((56d, 368d), places[1]);
    Eq((272d, 52d), places[2]);
});

Test("visuais: um clique sempre aponta para cores e efeito que existem", () =>
{
    foreach (var scene in Scenes.All)
    {
        Eq(scene.Look, Looks.Find(scene.Look).Id);
        Eq(true, Scenes.Effects.Any(e => e.Id == scene.Effect));
    }
    Eq(Scenes.All[0], Scenes.Next(Scenes.All[^1].Id));
    Eq(Scenes.All[0], Scenes.Next(""));
});

Test("ilha: cor da capa mantém o texto legível", () =>
{
    foreach (var (r, g, b) in new (byte, byte, byte)[] { (255, 255, 255), (255, 230, 0), (10, 10, 10), (200, 40, 60) })
    {
        Eq(true, Looks.Contrast(CoverTint.From(r, g, b, true), "#FFFFFF") >= 7);
        Eq(true, Looks.Contrast(CoverTint.From(r, g, b, false), "#2A2627") >= 7);
    }
});

Test("ilha: aviso, foco, música e relógio por ordem de prioridade", () =>
{
    IslandSummary Read(string? notice, bool focus, bool music, bool paused = false, bool finished = false) =>
        IslandSummary.Select(notice, focus, finished, paused, "4:12", music, true, "Uma faixa", "11:11");
    Eq(4, Read("App · Nome", true, true).Tab);
    Eq(false, Read("App · Nome", false, true).Media);
    Eq(2, Read(null, true, true).Tab);
    Eq("Pausa  4:12", Read(null, true, true, true).Text);
    Eq("Tempo!", Read(null, true, true, false, true).Text);
    Eq("Uma faixa", Read(null, false, true).Text);
    Eq(0, Read(null, false, true).Tab);
    Eq("11:11", Read(null, false, false).Text);
    Eq(3, Read(null, false, false).Tab);
});

Test("painéis: pesquisa local por acentos, maiúsculas e várias palavras", () =>
{
    string[] names = ["Editar músicas", "Música tranquila", "Música - Viagem", "Relógio"];
    var results = DockPanels.Find(names, n => n, "  MUSICA  ").ToArray();
    Eq(3, results.Length);
    Eq(names[1], results[0]);
    Eq(names[2], results[1]);
    Eq(names[0], results[2]);
    Eq(names[2], DockPanels.Find(names, n => n, "viagem musica").Single());
    Eq(0, DockPanels.Find(names, n => n, "inexistente").Count());
    Eq(names.Length, DockPanels.Find(names, n => n, "   ").Count());
});

Test("painéis: ancorar no ícone sem sair da tela, inclusive em monitor à esquerda", () =>
{
    var area = new Box(-1920, -100, 1920, 1080);
    var left = DockPanels.Place(area, new Box(-1910, 840, 50, 60), 642, 510, 9);
    Eq(-1920d, left.X);
    Eq(831d, left.Bottom);
    var right = DockPanels.Place(area, new Box(-50, 840, 38, 60), 642, 510, 9);
    Eq(0d, right.Right);
    var above = DockPanels.Place(area, new Box(-920, -90, 40, 60), 600, 400, 8);
    Eq(-22d, above.Y);
    Eq(-1200d, above.X);
});

Test("dock: bandeja temporária não cancela a restauração nem o vigia", () =>
{
    Eq(BarAction.Monitor, TaskbarPolicy.Decide(true, true, false, true, true, true, true));
    Eq(BarAction.Rehide, TaskbarPolicy.Decide(true, true, false, true, true, true, false));
    Eq(BarAction.Restore, TaskbarPolicy.Decide(false, true, false, true, true, true, true));
    Eq(BarAction.Restore, TaskbarPolicy.Decide(true, false, false, true, true, true, true));
    Eq(BarAction.Start, TaskbarPolicy.Decide(true, true, false, true, false, true, true));
});

Test("dock: reserva espaço para Mais apps e controles em telas pequenas", () =>
{
    foreach (var width in new[] { 460, 540, 640, 820, 960, 1280, 1366, 1920 })
    foreach (var apps in new[] { 0, 1, 12, 80 })
    foreach (var system in new[] { true, false })
    {
        var size = width < 480 ? 23 : width < 600 ? 31 : 50;
        var result = DockLayout.Fit(width, size, system, apps, 3);
        var slot = size + 10;
        var visible = Math.Min(apps, result.Capacity) + (result.Capacity < apps ? 1 : 0);
        var total = slot * (4 + visible + result.Minimized) + 64 + 2 * Math.Ceiling(slot * .8) +
            150 + (result.Expanded ? 68 : 0) + (result.Status ? 98 : 0);
        if (total > width) throw new Exception($"Barra {total} não cabe em {width}");
        if (!system) Eq(false, result.Expanded || result.Status);
    }
    Eq(true, DockLayout.Fit(1366, 39, true, 6, 2).Status);
});

Test("dock: bateria ausente ou desconhecida não exibe carga fictícia", () =>
{
    Eq("", DockLayout.Battery(1, false, true));
    Eq("", DockLayout.Battery(float.NaN, true, false));
    Eq("", DockLayout.Battery(2.55f, true, true));
    Eq("73%", DockLayout.Battery(.73f, true, false));
    Eq("⚡100%", DockLayout.Battery(1, true, true));
});

Test("dock: tela cheia mantém a sessão e avisos pedem nova ocultação", () =>
{
    Eq(BarAction.Start, TaskbarPolicy.Decide(true, true, true, false, false, true));
    Eq(BarAction.Monitor, TaskbarPolicy.Decide(true, true, false, true, true, false));
    Eq(BarAction.Rehide, TaskbarPolicy.Decide(true, true, false, true, true, true));
    Eq(BarAction.Rehide, TaskbarPolicy.Decide(true, true, true, true, true, true));
    Eq(BarAction.Start, TaskbarPolicy.Decide(true, true, true, true, false, false));
    Eq(BarAction.Restore, TaskbarPolicy.Decide(false, true, true, true, true, true));
    Eq(BarAction.Restore, TaskbarPolicy.Decide(true, false, false, true, true, false));
    Eq(BarAction.Restore, TaskbarPolicy.Decide(true, true, false, false, false, true));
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

/// <summary>Imita o Supabase do Juki novo: login, leitura por revisão e push_records (vale o mais recente).</summary>
sealed class FakeJuki : HttpMessageHandler
{
    private readonly Dictionary<string, (long Rev, JsonObject Data)> _rows = [];
    private long _rev;
    public int Writes, LastPush;
    public long LastSince;
    public bool Offline, Broken;
    /// <summary>Simula outro aparelho gravando entre a leitura e a escrita do Lume.</summary>
    public Action? BeforePush;

    public void Put(JsonObject record) => _rows[record["id"]!.GetValue<string>()] = (++_rev, (JsonObject)record.DeepClone());
    public JsonObject Data(string id) => (JsonObject)_rows[id].Data.DeepClone();
    public IEnumerable<JsonObject> All() => _rows.Values.Select(r => r.Data);

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct)
    {
        if (Offline) throw new HttpRequestException("offline");
        var path = req.RequestUri!.AbsolutePath;
        if (path.EndsWith("/token")) return Reply("""{"access_token":"a","refresh_token":"r","expires_in":3600,"user":{"id":"u1"}}""");
        if (Broken) return Reply("""{"message":"relation does not exist"}""", HttpStatusCode.NotFound);
        if (path.EndsWith("/records"))
        {
            var since = long.Parse(System.Text.RegularExpressions.Regex.Match(req.RequestUri.Query, @"rev=gt\.(\d+)").Groups[1].Value);
            LastSince = since;
            var kinds = new[] { "task", "occurrence", "settings", "ledger" };
            var rows = _rows.Values.Where(r => r.Rev > since && kinds.Contains(r.Data["kind"]!.GetValue<string>())).OrderBy(r => r.Rev).Take(500)
                .Select(r => (JsonNode)new JsonObject { ["data"] = r.Data.DeepClone(), ["rev"] = r.Rev }).ToArray();
            return Reply(new JsonArray(rows).ToJsonString());
        }
        var items = JsonNode.Parse(await req.Content!.ReadAsStringAsync(ct))!["items"]!.AsArray();
        LastPush = items.Count;
        var other = BeforePush; BeforePush = null; other?.Invoke();
        foreach (var item in items)
        {
            var data = (JsonObject)item!["data"]!;
            if (_rows.TryGetValue(item["id"]!.GetValue<string>(), out var old) &&
                string.CompareOrdinal(item["updated_at"]!.GetValue<string>(), old.Data["updatedAt"]!.GetValue<string>()) <= 0) continue;
            Put(data);
        }
        Writes++;
        return Reply("null");
    }

    private static HttpResponseMessage Reply(string json, HttpStatusCode code = HttpStatusCode.OK) =>
        new(code) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
}
