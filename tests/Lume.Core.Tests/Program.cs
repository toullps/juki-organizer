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
    Eq("rosa,perola,baunilha,lavanda,ceu,jardim,lago", string.Join(",", Looks.All.Select(l => l.Id)));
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
