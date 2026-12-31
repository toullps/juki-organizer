using System.Windows;
using Lume.Core;
using Lume.Desktop.Services;

namespace Lume.Desktop;

public partial class App : Application
{
    private Mutex? _mutex;
    private EventWaitHandle? _show;
    private Shell? _shell;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        // Uma instância só: abrir de novo traz o painel existente.
        _mutex = new Mutex(true, $@"Local\{Branding.DataFolder}", out var first);
        _show = new EventWaitHandle(false, EventResetMode.AutoReset, $@"Local\{Branding.DataFolder}.Painel");
        if (!first) { _show.Set(); Shutdown(); return; }

        DispatcherUnhandledException += (_, args) =>
        {
            // Sem textos de tarefas no registro de erro.
            Log(args.Exception);
            MessageBox.Show("Algo deu errado. Suas tarefas continuam salvas.\nDetalhes em erros.log na pasta de dados.", Branding.AppName);
            args.Handled = true;
        };

        try { _shell = new Shell(this); _shell.Start(); }
        catch (Exception ex)
        {
            Log(ex);
            MessageBox.Show($"Não consegui iniciar: {ex.Message}", Branding.AppName);
            Shutdown();
            return;
        }
        var waiter = new Thread(() => { while (_show.WaitOne()) Dispatcher.BeginInvoke(() => _shell?.OpenPanel()); }) { IsBackground = true };
        waiter.Start();
    }

    public static string DataFolder => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Branding.DataFolder);

    private static void Log(Exception ex)
    {
        try
        {
            Directory.CreateDirectory(DataFolder);
            File.AppendAllText(Path.Combine(DataFolder, "erros.log"), $"{DateTime.Now:s} {ex.GetType().Name}\n{ex.StackTrace}\n\n");
        }
        catch (IOException) { }
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _shell?.Dispose();
        base.OnExit(e);
    }
}
