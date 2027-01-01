using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json.Nodes;

namespace Lume.Core;

/// <summary>Protege o token de sessão em repouso (DPAPI no Windows).</summary>
public interface ISecretProtector
{
    string Protect(string plain);
    string? Unprotect(string cipher);
}

public enum JukiStatus { Disconnected, Syncing, Synced, Offline, NeedsLogin, Error }

public sealed class JukiException(string message, bool auth = false) : Exception(message)
{
    public bool Auth { get; } = auth;
}

/// <summary>
/// Liga o Lume à mesma conta do Juki. A senha não é guardada; só o token de sessão, protegido.
/// Cada sincronização baixa o que mudou, aplica as alterações pendentes sobre a versão atual e envia
/// só os registros alterados por push_records (no servidor, vale a edição mais recente).
/// </summary>
public sealed class JukiService(LumeStore store, ISecretProtector protector, HttpClient http)
{
    private readonly SemaphoreSlim _lock = new(1, 1);
    private string? _access;
    private DateTime _accessUntil;

    public JukiStatus Status { get; private set; } = store.GetMeta("juki.token") is null ? JukiStatus.Disconnected : JukiStatus.Offline;
    public string? Message { get; private set; }
    public string? Email => store.GetMeta("juki.email");
    public bool Connected => store.GetMeta("juki.user") is not null;
    public event Action? Changed;
    public int PendingCount => store.Pending().Count;
    public DateTime? LastSync => DateTime.TryParse(store.GetMeta("juki.lastsync"), System.Globalization.CultureInfo.InvariantCulture,
        System.Globalization.DateTimeStyles.RoundtripKind, out var d) ? d : null;
    /// <summary>Avisos de conflito da última sincronização que os teve.</summary>
    public string? Notice => store.GetMeta("juki.notice");
    public void DismissNotice() { store.SetMeta("juki.notice", null); Changed?.Invoke(); }

    private void Set(JukiStatus s, string? message = null) { Status = s; Message = message; Changed?.Invoke(); }

    public async Task SignInAsync(string email, string password, CancellationToken ct = default)
    {
        await _lock.WaitAsync(ct);
        try
        {
            var session = await TokenAsync("password", new JsonObject { ["email"] = email.Trim(), ["password"] = password }, ct);
            var user = session["user"].Str("id") ?? throw new JukiException("Resposta de login inválida.");
            var previous = store.GetMeta("juki.user");
            if (previous is not null && previous != user) store.ForgetJuki();
            store.SetMeta("juki.user", user);
            store.SetMeta("juki.email", email.Trim());
            Accept(session);
            Set(JukiStatus.Offline);
        }
        finally { _lock.Release(); }
        await SyncAsync(ct);
    }

    public void SignOut()
    {
        if (_access is { } access) _ = RevokeAsync(access);
        _access = null;
        foreach (var k in new[] { "juki.token", "juki.user", "juki.email" }) store.SetMeta(k, null);
        store.ForgetJuki();
        Set(JukiStatus.Disconnected);
    }

    /// <summary>Encerra esta sessão no servidor (as de outros aparelhos continuam). Sem rede, só sai daqui.</summary>
    private async Task RevokeAsync(string access)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{Branding.JukiUrl}/auth/v1/logout?scope=local");
            req.Headers.Add("apikey", Branding.JukiKey);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            using var res = await http.SendAsync(req);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or ObjectDisposedException) { }
    }

    private void Accept(JsonObject session)
    {
        _access = session.Str("access_token") ?? throw new JukiException("Resposta de login inválida.");
        _accessUntil = DateTime.UtcNow.AddSeconds((session.Int("expires_in") ?? 3600) - 60);
        if (session.Str("refresh_token") is { } r) store.SetMeta("juki.token", protector.Protect(r));
    }

    private async Task<JsonObject> TokenAsync(string grant, JsonObject body, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{Branding.JukiUrl}/auth/v1/token?grant_type={grant}");
        req.Headers.Add("apikey", Branding.JukiKey);
        req.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        using var res = await http.SendAsync(req, ct);
        var text = await res.Content.ReadAsStringAsync(ct);
        if (res.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            throw new JukiException(grant == "password" ? "E-mail ou senha incorretos." : "Sua sessão expirou. Entre de novo.", auth: true);
        if (!res.IsSuccessStatusCode) throw new JukiException($"O Juki respondeu com erro {(int)res.StatusCode}.");
        return JsonNode.Parse(text) as JsonObject ?? throw new JukiException("Resposta de login inválida.");
    }

    private async Task FreshTokenAsync(CancellationToken ct)
    {
        if (_access is not null && DateTime.UtcNow < _accessUntil) return;
        var token = store.GetMeta("juki.token") is { } c ? protector.Unprotect(c) : null;
        if (token is null) throw new JukiException("Entre na sua conta do Juki.", auth: true);
        Accept(await TokenAsync("refresh_token", new JsonObject { ["refresh_token"] = token }, ct));
    }

    /// <summary>Sessão válida para o aviso em tempo real; null sem login ou sem conexão.</summary>
    public async Task<(string Token, string User)?> SessionAsync(CancellationToken ct = default)
    {
        if (!Connected) return null;
        await _lock.WaitAsync(ct);
        try
        {
            await FreshTokenAsync(ct);
            return store.GetMeta("juki.user") is { } user ? (_access!, user) : null;
        }
        catch (Exception e) when (e is JukiException or HttpRequestException or TaskCanceledException) { return null; }
        finally { _lock.Release(); }
    }

    private async Task<(HttpStatusCode Code, string Body)> SendAsync(HttpMethod method, string path, JsonObject? body, CancellationToken ct, bool retry = true)
    {
        await FreshTokenAsync(ct);
        using var req = new HttpRequestMessage(method, Branding.JukiUrl + path);
        req.Headers.Add("apikey", Branding.JukiKey);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _access);
        if (body is not null) req.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        using var res = await http.SendAsync(req, ct);
        if (res.StatusCode == HttpStatusCode.Unauthorized)
        {
            _access = null;
            // token vencido antes da hora: renova e tenta uma vez
            if (retry) return await SendAsync(method, path, (JsonObject?)body?.DeepClone(), ct, retry: false);
        }
        return (res.StatusCode, await res.Content.ReadAsStringAsync(ct));
    }

    /// <summary>Traz o que mudou desde a última vez e envia o que está na fila.</summary>
    public async Task SyncAsync(CancellationToken ct = default)
    {
        if (!Connected) return;
        await _lock.WaitAsync(ct);
        try
        {
            Set(JukiStatus.Syncing);
            var ops = store.Pending();
            var conflicts = new List<string>();
            // Grava e lê de novo: a pendência só sai da fila quando o Juki já tem a mudança. Se outro aparelho
            // gravou no meio, o servidor recusa a nossa e ela é reaplicada sobre a versão nova.
            for (var attempt = 1; ; attempt++)
            {
                var db = await PullAsync(ct);
                var next = (JsonObject)db.DeepClone();
                var changed = new HashSet<string>();
                foreach (var (_, op) in ops) JukiRecords.Apply(next, op, changed, conflicts);
                if (changed.Count == 0)
                {
                    store.CommitSync(next, ops.Select(o => o.Id));
                    break;
                }
                if (attempt > 3) throw new JukiException("O Juki mudou várias vezes durante o envio. As mudanças ficam guardadas e vão depois.");
                var before = new JsonObject();
                foreach (var id in changed)
                    if (db[id] is JsonObject old) before[id] = old.DeepClone();
                store.BackupRemote(long.Parse(store.GetMeta("juki.rev") ?? "0"), before);
                foreach (var batch in changed.Chunk(200))
                {
                    var items = new JsonArray(batch.Select(id => (JsonNode)new JsonObject
                    {
                        ["id"] = id, ["kind"] = next[id]!["kind"]!.DeepClone(), ["updated_at"] = next[id]!["updatedAt"]!.DeepClone(), ["data"] = next[id]!.DeepClone(),
                    }).ToArray());
                    var (code, _) = await SendAsync(HttpMethod.Post, "/rest/v1/rpc/push_records", new JsonObject { ["items"] = items }, ct);
                    if (code is not (HttpStatusCode.OK or HttpStatusCode.NoContent))
                        throw new JukiException($"Não consegui gravar no Juki (erro {(int)code}).", code == HttpStatusCode.Unauthorized);
                }
            }
            if (conflicts.Count > 0) store.SetMeta("juki.notice", string.Join("\n", conflicts.Distinct()));
            store.SetMeta("juki.lastsync", DateTime.Now.ToString("o"));
            Set(JukiStatus.Synced);
        }
        catch (JukiException e) { Set(e.Auth ? JukiStatus.NeedsLogin : JukiStatus.Error, e.Message); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { Set(JukiStatus.Offline, $"Sem conexão: {ConnectionProblem.Describe(e)}. As mudanças ficam guardadas e vão depois."); }
        catch (Exception e) when (e is System.Text.Json.JsonException or IOException or InvalidOperationException or InvalidDataException or FormatException) { Set(JukiStatus.Error, "Não consegui sincronizar: " + e.Message); }
        finally { _lock.Release(); }
    }

    /// <summary>Baixa em páginas os registros com revisão maior que a guardada.</summary>
    private async Task<JsonObject> PullAsync(CancellationToken ct)
    {
        var db = store.JukiCache();
        var rev = long.Parse(store.GetMeta("juki.rev") ?? "0");
        var kinds = string.Join(",", JukiRecords.Kinds);
        while (true)
        {
            var (code, body) = await SendAsync(HttpMethod.Get, $"/rest/v1/records?select=data,rev&rev=gt.{rev}&kind=in.({kinds})&order=rev&limit=500", null, ct);
            if (code != HttpStatusCode.OK) throw new JukiException($"Não consegui ler o Juki (erro {(int)code}).", code == HttpStatusCode.Unauthorized);
            if (JsonNode.Parse(body) is not JsonArray rows) throw new JukiException("O formato dos dados do Juki mudou. Atualize o Lume antes de sincronizar.");
            foreach (var row in rows)
            {
                if (row?["data"] is JsonObject record) JukiRecords.Merge(db, record);
                rev = Math.Max(rev, row!["rev"]!.GetValue<long>());
            }
            if (rows.Count < 500) break;
        }
        store.SaveJukiCache(db, rev);
        return db;
    }
}
