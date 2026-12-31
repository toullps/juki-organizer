using System.Net.Http;
using System.Net.Sockets;

namespace Lume.Core;

/// <summary>Em que etapa a conexão falhou. Nunca inclui endereço, e-mail, senha ou token.</summary>
public static class ConnectionProblem
{
    public static string Describe(Exception e)
    {
        if (e is TaskCanceledException) return "o servidor não respondeu em 20 segundos";
        if (e is not HttpRequestException h) return "falha de rede";
        var code = h.InnerException is SocketException s ? $" (erro de rede {(int)s.SocketErrorCode})" : "";
        return h.HttpRequestError switch
        {
            HttpRequestError.NameResolutionError => "não achei o endereço do servidor (DNS)",
            HttpRequestError.SecureConnectionError => "falha na conexão segura (TLS)",
            HttpRequestError.ConnectionError => "a conexão foi recusada ou bloqueada" + code,
            HttpRequestError.ProxyTunnelError => "o proxy da rede recusou a conexão",
            var other => $"falha de rede ({other})" + code,
        };
    }
}
