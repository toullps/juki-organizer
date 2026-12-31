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
/// Liga o Lume à mesma conta do Juki Organizer. A senha não é guardada; só o token de sessão,
/// protegido. Toda gravação relê a versão da nuvem, aplica apenas as alterações pendentes e usa
/// save_app_state com a versão lida, então nunca passa por cima do que outro aparelho gravou.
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

    private async Task<(HttpStatusCode Code, string Body)> SendAsync(HttpMethod method, string path, JsonObject? body, CancellationToken ct, bool retry = true)
    {
        if (_access is null || DateTime.UtcNow >= _accessUntil)
        {
            var token = store.GetMeta("juki.token") is { } c ? protector.Unprotect(c) : null;
            if (token is null) throw new JukiException("Entre na sua conta do Juki.", auth: true);
            Accept(await TokenAsync("refresh_token", new JsonObject { ["refresh_token"] = token }, ct));
        }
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

    /// <summary>Envia o que está na fila e traz as novidades.</summary>
    public async Task SyncAsync(CancellationToken ct = default)
    {
        if (!Connected) return;
        await _lock.WaitAsync(ct);
        try
        {
            Set(JukiStatus.Syncing);
            for (var attempt = 0; attempt < 4; attempt++)
            {
                var ops = store.Pending();
                var (code, body) = await SendAsync(HttpMethod.Get, "/rest/v1/app_state?select=data,rev", null, ct);
                if (code != HttpStatusCode.OK) throw new JukiException($"Não consegui ler o Juki (erro {(int)code}).", code == HttpStatusCode.Unauthorized);
                if (JsonNode.Parse(body) is not JsonArray { Count: > 0 } rows)
                    throw new JukiException("A conta ainda não tem dados. Abra o Juki no navegador uma vez.");
                var data = rows[0]!["data"] as JsonObject;
                var rev = rows[0]!["rev"]!.GetValue<long>();
                if (data is null || data.Int("version") != Branding.JukiDataVersion || data["tasks"] is not JsonArray)
                    throw new JukiException("O formato dos dados do Juki mudou. Atualize o Lume antes de sincronizar.");

                var next = (JsonObject)data.DeepClone();
                var changed = false;
                var conflicts = new List<string>();
                foreach (var (_, op) in ops) changed |= TaskDocument.Apply(next, op, conflicts);
                if (changed)
                {
                    store.BackupRemote(rev, data);
                    var (pc, pb) = await SendAsync(HttpMethod.Post, "/rest/v1/rpc/save_app_state",
                        new JsonObject { ["p_data"] = next.DeepClone(), ["p_base_rev"] = rev, ["p_force"] = false }, ct);
                    if (pc != HttpStatusCode.OK)
                    {
                        if (pb.Contains("conflito", StringComparison.Ordinal)) continue; // outro aparelho gravou: relê e reaplica
                        throw new JukiException($"Não consegui gravar no Juki (erro {(int)pc}).", pc == HttpStatusCode.Unauthorized);
                    }
                }
                store.CommitSync(next, ops.Select(o => o.Id));
                if (conflicts.Count > 0) store.SetMeta("juki.notice", string.Join("\n", conflicts.Distinct()));
                store.SetMeta("juki.lastsync", DateTime.Now.ToString("o"));
                Set(JukiStatus.Synced);
                return;
            }
            throw new JukiException("O Juki está mudando em outro aparelho. Tento de novo em instantes.");
        }
        catch (JukiException e) { Set(e.Auth ? JukiStatus.NeedsLogin : JukiStatus.Error, e.Message); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { Set(JukiStatus.Offline, $"Sem conexão: {ConnectionProblem.Describe(e)}. As mudanças ficam guardadas e vão depois."); }
        catch (Exception e) when (e is System.Text.Json.JsonException or IOException or InvalidOperationException or InvalidDataException) { Set(JukiStatus.Error, "Não consegui sincronizar: " + e.Message); }
        finally { _lock.Release(); }
    }
}
