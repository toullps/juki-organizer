using System.Windows;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Views;

namespace Lume.Desktop.Services;

/// <summary>Na compilação: monta cada tela nova e exercita as chamadas ao Windows com dados descartáveis.</summary>
public sealed partial class Shell
{
    private List<string> PreviewDesk(Action<string, FrameworkElement> shot)
    {
        var report = new List<string>();
        void Settle() => _app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);

        foreach (var id in DeskIds) Settings.Widget(id).Visible = true;
        Desk.Note = "Nota de exemplo";
        Desk.CountdownTitle = "viagem (exemplo)";
        Desk.CountdownDate = DeskData.Key(DateOnly.FromDateTime(DateTime.Now).AddDays(24));
        ShowWidgets();
        RefreshDesk(DateTime.Now);
        FeedCat();
        Settle();
        foreach (var id in DeskIds)
        {
            _windows[id].UpdateLayout();
            shot("widget-" + id, (FrameworkElement)_windows[id].Content);
        }
        LineUp();
        report.Add($"widgets soltos: {DeskIds.Count(id => _windows[id].IsVisible)}/{DeskIds.Length}");

        foreach (var page in new[] { "inicio", "foco", "gato", "widgets", "visuais" })
        {
            OpenHub(page);
            _hub!.UpdateLayout();
            Settle();
            shot("central-" + page, (FrameworkElement)_hub.Content);
        }
        _hub!.Close();

        var temp = Path.Combine(Path.GetTempPath(), "lume-teste-" + Guid.NewGuid().ToString("n"));
        foreach (var scene in Scenes.All) Wallpaper.Render(scene, temp);
        report.Add($"papeis de parede: {Directory.GetFiles(Path.Combine(temp, "papeis")).Length}/{Scenes.All.Count}");

        var source = Directory.CreateDirectory(Path.Combine(temp, "origem")).FullName;
        var target = Directory.CreateDirectory(Path.Combine(temp, "destino")).FullName;
        File.WriteAllText(Path.Combine(source, "a.txt"), "exemplo");
        var copied = FileOps.Transfer(0, [Path.Combine(source, "a.txt")], target, false);
        var renamed = FileOps.RenameTo(0, Path.Combine(target, "a.txt"), "b.txt");
        var folder = FileOps.NewFolder(target);
        var moved = FileOps.Transfer(0, [Path.Combine(target, "b.txt")], folder, true);
        if (!copied || !renamed || !moved || !File.Exists(Path.Combine(folder, "b.txt")))
            throw new InvalidOperationException($"Operações de arquivo falharam: {copied} {renamed} {moved}");
        report.Add("arquivos: copiar, renomear, nova pasta e mover ok");

        var files = new FilesWindow(this);
        files.Start(source);
        files.Show();
        Settle();
        Thread.Sleep(600);
        Settle();
        files.UpdateLayout();
        shot("arquivos", (FrameworkElement)files.Content);
        files.Close();

        report.Add($"programas com som: {AppVolumes.Read().Count}");
        Clipboard.Enable(true);
        Clipboard.Enable(false);

        var effects = new EffectsWindow("chuva");
        effects.Run(true);
        Thread.Sleep(200);
        Settle();
        effects.Run(false);
        effects.Close();

        // só na máquina descartável de compilação: escreve e desfaz a opção de pasta padrão
        if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true")
        {
            const string key = @"Software\Classes\Directory\shell\abrirnolume";
            if (!DefaultFiles.Apply(true, temp)) throw new InvalidOperationException("Não registrou a pasta padrão.");
            bool on;
            using (var created = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(key)) on = created != null;
            DefaultFiles.Apply(false, temp);
            using var left = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(key);
            if (!on || left != null) throw new InvalidOperationException("A pasta padrão não foi ligada e desfeita.");
            report.Add("pasta padrão: ligada e desfeita ok");
        }
        return report;
    }
}
