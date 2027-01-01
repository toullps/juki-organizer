using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Lume.Core;

/// <summary>
/// Escuta o aviso de mudança do Juki (Supabase Realtime). O aviso só diz que algo mudou:
/// os dados continuam vindo pela sincronização normal. Ao (re)assinar também sincroniza,
/// para pegar o que mudou enquanto estava desligado.
/// </summary>
public sealed class JukiLive(Uri url, Func<CancellationToken, Task<(string Token, string User)?>> session, Func<Task> changed, TimeSpan? retry = null)
{
    private const string Topic = "realtime:lume";
    private readonly TimeSpan _retry = retry ?? TimeSpan.FromSeconds(5);
    private int _ref;

    public bool Subscribed { get; private set; }
    public event Action? StateChanged;

    private void SetSubscribed(bool on)
    {
        if (Subscribed == on) return;
        Subscribed = on;
        StateChanged?.Invoke();
    }

    public async Task RunAsync(CancellationToken ct)
    {
        var wait = _retry;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                if (await session(ct) is { } s)
                {
                    await ListenAsync(s.Token, s.User, ct);
                    if (Subscribed) wait = _retry;
                }
            }
            catch (Exception e) when (e is WebSocketException or IOException or HttpRequestException or JsonException or OperationCanceledException or InvalidOperationException) { }
            SetSubscribed(false);
            try { await Task.Delay(wait, ct); }
            catch (OperationCanceledException) { break; }
            wait = TimeSpan.FromTicks(Math.Min(wait.Ticks * 2, TimeSpan.FromSeconds(30).Ticks)); // sem insistir
        }
    }

    private async Task ListenAsync(string token, string user, CancellationToken ct)
    {
        using var socket = new ClientWebSocket();
        using var over = CancellationTokenSource.CreateLinkedTokenSource(ct);
        await socket.ConnectAsync(url, over.Token);
        var sending = new SemaphoreSlim(1, 1);

        async Task Send(string topic, string name, JsonObject payload)
        {
            var message = new JsonObject { ["topic"] = topic, ["event"] = name, ["payload"] = payload, ["ref"] = Interlocked.Increment(ref _ref).ToString() };
            if (topic == Topic) message["join_ref"] = "1";
            await sending.WaitAsync(over.Token);
            try { await socket.SendAsync(Encoding.UTF8.GetBytes(message.ToJsonString()), WebSocketMessageType.Text, true, over.Token); }
            finally { sending.Release(); }
        }

        await Send(Topic, "phx_join", new JsonObject
        {
            ["config"] = new JsonObject
            {
                ["postgres_changes"] = new JsonArray(new JsonObject { ["event"] = "*", ["schema"] = "public", ["table"] = "records", ["filter"] = "user_id=eq." + user }),
            },
            ["access_token"] = token,
        });

        var heartbeat = Task.Run(async () =>
        {
            try
            {
                while (true)
                {
                    await Task.Delay(TimeSpan.FromSeconds(25), over.Token);
                    var now = await session(over.Token);
                    if (now is not { } s || s.User != user) { over.Cancel(); return; } // saiu da conta
                    if (s.Token != token) await Send(Topic, "access_token", new JsonObject { ["access_token"] = token = s.Token });
                    await Send("phoenix", "heartbeat", new JsonObject());
                }
            }
            catch (Exception e) when (e is OperationCanceledException or WebSocketException or IOException or HttpRequestException) { over.Cancel(); }
        });

        try
        {
            var buffer = new byte[16 * 1024];
            using var text = new MemoryStream();
            while (socket.State == WebSocketState.Open)
            {
                // o servidor responde a cada batimento; um minuto de silêncio é conexão morta
                using var silence = CancellationTokenSource.CreateLinkedTokenSource(over.Token);
                silence.CancelAfter(TimeSpan.FromSeconds(60));
                var read = await socket.ReceiveAsync(buffer, silence.Token);
                if (read.MessageType == WebSocketMessageType.Close) break;
                text.Write(buffer, 0, read.Count);
                if (!read.EndOfMessage) continue;
                var message = JsonNode.Parse(Encoding.UTF8.GetString(text.ToArray())) as JsonObject;
                text.SetLength(0);
                if (message.Str("topic") != Topic) continue;
                var payload = message!["payload"] as JsonObject;
                switch (message.Str("event"))
                {
                    case "postgres_changes":
                        await changed();
                        break;
                    case "system" when payload.Str("extension") == "postgres_changes":
                        var ok = payload.Str("status") == "ok";
                        SetSubscribed(ok);
                        if (ok) await changed();
                        break;
                    case "phx_reply" when payload.Str("status") == "error":
                    case "phx_close" or "phx_error":
                        return;
                }
            }
        }
        finally
        {
            over.Cancel();
            await heartbeat;
        }
    }
}
