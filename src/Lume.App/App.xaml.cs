using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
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
        if (e.Args is ["--capturas", var folder]) { Capture(folder); return; }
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

    private static string? _dataOverride;
    public static string DataFolder => _dataOverride ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Branding.DataFolder);

    /// <summary>Usado na compilação: monta tudo com dados fictícios, salva imagens e sai.</summary>
    private void Capture(string folder)
    {
        Directory.CreateDirectory(folder);
        _dataOverride = Path.Combine(Path.GetTempPath(), "lume-capturas-" + Guid.NewGuid().ToString("n"));
        Interop.Motion.UserReduced = true;
        var code = 0;
        try
        {
            _shell = new Shell(this);
            _shell.Settings.ReduceMotion = true;
            var report = _shell.Preview((name, element) => Snapshot(Path.Combine(folder, name + ".png"), element));
            File.WriteAllLines(Path.Combine(folder, "resultado.txt"), report.Prepend("ok"), System.Text.Encoding.UTF8);
        }
        catch (Exception ex)
        {
            File.WriteAllText(Path.Combine(folder, "resultado.txt"), ex.ToString());
            code = 1;
        }
        Shutdown(code);
    }

    private static void Snapshot(string file, FrameworkElement element)
    {
        var size = new Size(Math.Ceiling(element.ActualWidth), Math.Ceiling(element.ActualHeight));
        if (size.Width < 1 || size.Height < 1) return;
        var picture = new DrawingVisual();
        using (var dc = picture.RenderOpen())
        {
            dc.DrawRectangle(new LinearGradientBrush(Color.FromRgb(0x5E, 0x86, 0x9C), Color.FromRgb(0x1C, 0x2A, 0x3A), 60), null, new Rect(size));
            dc.DrawRectangle(new VisualBrush(element) { Stretch = Stretch.None }, null, new Rect(size));
        }
        var bitmap = new RenderTargetBitmap((int)size.Width, (int)size.Height, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(picture);
        var png = new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(bitmap));
        using var stream = File.Create(file);
        png.Save(stream);
    }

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
