using System.Windows.Threading;
using Lume.Core;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

namespace Lume.Desktop.Services;

/// <summary>
/// Mostra avisos de conversa que o próprio Windows já exibiu. Desligado por padrão, só lê após a pessoa
/// permitir, e guarda os textos apenas na memória. Não conversa com o Discord nem responde mensagens.
/// </summary>
public sealed class AlertService
{
    private readonly DispatcherTimer _timer = new() { Interval = TimeSpan.FromSeconds(3) };
    public IReadOnlyList<Alert> Recent { get; private set; } = [];
    public string State { get; private set; } = "Avisos de conversas estão desligados.";
    public event Action? Changed;

    public AlertService() => _timer.Tick += async (_, _) => await ReadAsync();

    private void Set(string state, IReadOnlyList<Alert>? recent = null)
    {
        var list = recent ?? [];
        if (state == State && list.SequenceEqual(Recent)) return;
        (State, Recent) = (state, list);
        Changed?.Invoke();
    }

    /// <summary>ask = a pessoa acabou de ligar a opção: o Windows pode mostrar o pedido de permissão.</summary>
    public async Task StartAsync(bool ask)
    {
        try
        {
            var listener = UserNotificationListener.Current;
            var status = ask ? await listener.RequestAccessAsync() : listener.GetAccessStatus();
            if (status != UserNotificationListenerAccessStatus.Allowed)
            {
                Set("O Windows não liberou o acesso aos avisos. Veja em Configurações do Windows > Privacidade > Notificações.");
                return;
            }
            _timer.Start();
            await ReadAsync();
        }
        catch (Exception e)
        {
            // sem identidade de pacote, algumas versões do Windows recusam esta função
            Set($"Este Windows não permitiu ler avisos nesta versão do Lume (0x{e.HResult:X8}).");
        }
    }

    public void Stop()
    {
        _timer.Stop();
        Set("Avisos de conversas estão desligados.");
    }

    private async Task ReadAsync()
    {
        try
        {
            var listener = UserNotificationListener.Current;
            if (listener.GetAccessStatus() != UserNotificationListenerAccessStatus.Allowed)
            {
                _timer.Stop();
                Set("O acesso aos avisos foi retirado no Windows.");
                return;
            }
            var list = new List<Alert>();
            foreach (var n in await listener.GetNotificationsAsync(NotificationKinds.Toast))
            {
                var texts = n.Notification.Visual.GetBinding(KnownNotificationBindings.ToastGeneric)?.GetTextElements().Select(t => t.Text).ToList();
                if (texts is not { Count: > 0 }) continue;
                list.Add(new Alert(n.Id, n.AppInfo.DisplayInfo.DisplayName, texts[0], string.Join(" ", texts.Skip(1)), n.CreationTime));
            }
            var recent = AlertFilter.Recent(list);
            Set(recent.Count == 0 ? "Permitido. Nenhum aviso de Discord, Telegram ou WhatsApp no Windows agora." : "Avisos recentes do Windows:", recent);
        }
        catch (Exception e)
        {
            _timer.Stop();
            Set($"Não consegui ler os avisos (0x{e.HResult:X8}).");
        }
    }

    public void Preview() => Set("Avisos recentes do Windows (dados simulados):",
        [new Alert(1, "Discord", "amiga_exemplo", "Mensagem de teste, não é real.", DateTimeOffset.Now)]);
}

/// <summary>Abre o Discord instalado pelo próprio endereço discord://.</summary>
public static class DiscordLink
{
    public static void Open()
    {
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("discord://-/channels/@me") { UseShellExecute = true })?.Dispose(); }
        catch (System.ComponentModel.Win32Exception) { System.Windows.MessageBox.Show("Não encontrei o Discord neste PC.", Branding.AppName); }
    }
}
