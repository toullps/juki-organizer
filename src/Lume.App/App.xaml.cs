using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;

namespace Lume.Desktop;

public partial class App : Application
{
    private Mutex? _mutex;
    private EventWaitHandle? _show;
    private Shell? _shell;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        if (e.Args is ["--capturas", var folder]) { Capture(folder); return; }
        if (e.Args is ["--teste-barra", var temp])
        {
            if (!await Taskbar.Hide(temp)) { Shutdown(1); return; }
            await Task.Delay(7000);
            if (!await Taskbar.Hide(temp)) { Shutdown(1); return; }
            await Task.Delay(15000); // recuperação se o executor do teste sumir
            Taskbar.Restore(temp);
            Shutdown();
            return;
        }
        if (e.Args is ["--vigia", var pid, var data]) { Taskbar.Watch(int.Parse(pid), data); Shutdown(); return; }
        var open = e.Args is ["--abrir", ..];
        var target = e.Args is ["--abrir", var raw] ? FolderArgument(raw) : null;
        // Uma instância só: abrir de novo traz o painel existente.
        _mutex = new Mutex(true, $@"Local\{Branding.DataFolder}", out var first);
        _show = new EventWaitHandle(false, EventResetMode.AutoReset, $@"Local\{Branding.DataFolder}.Painel");
        var openRequest = new EventWaitHandle(false, EventResetMode.AutoReset, $@"Local\{Branding.DataFolder}.Abrir");
        var requestFile = Path.Combine(DataFolder, "abrir.txt");
        if (!first)
        {
            if (open)
            {
                try { Directory.CreateDirectory(DataFolder); File.WriteAllText(requestFile, target ?? ""); openRequest.Set(); }
                catch (IOException) { }
            }
            else _show.Set();
            Shutdown();
            return;
        }

        // A barra do Windows volta se o Lume cair ou a sessão acabar.
        Taskbar.Restore(DataFolder);
        AppDomain.CurrentDomain.UnhandledException += (_, _) => Taskbar.Restore(DataFolder);
        SessionEnding += (_, _) => Taskbar.Stop(DataFolder);

        DispatcherUnhandledException += (_, args) =>
        {
            Taskbar.Stop(DataFolder);
            // Sem textos de tarefas no registro de erro.
            Log(args.Exception);
            MessageBox.Show("Algo deu errado. Suas tarefas continuam salvas.\nDetalhes em erros.log na pasta de dados.", Branding.AppName);
            args.Handled = true;
        };

        try { _shell = new Shell(this); _shell.Start(); }
        catch (Exception ex)
        {
            Taskbar.Stop(DataFolder);
            Log(ex);
            MessageBox.Show($"Não consegui iniciar: {ex.Message}", Branding.AppName);
            Shutdown();
            return;
        }
        var waiter = new Thread(() => { while (_show.WaitOne()) Dispatcher.BeginInvoke(() => _shell?.OpenPanel()); }) { IsBackground = true };
        waiter.Start();
        new Thread(() =>
        {
            while (openRequest.WaitOne())
                Dispatcher.BeginInvoke(() =>
                {
                    try { var path = File.ReadAllText(requestFile); _shell?.OpenFiles(path.Length > 0 ? path : null); }
                    catch (IOException) { _shell?.OpenFiles(); }
                });
        }) { IsBackground = true }.Start();
        if (open) _shell.OpenFiles(target);
    }

    /// <summary>O Windows passa "C:\" entre aspas, e a barra final acaba virando uma aspa.</summary>
    private static string? FolderArgument(string raw)
    {
        var path = raw.TrimEnd('"');
        if (path.Length == 2 && path[1] == ':') path += "\\";
        return Path.IsPathFullyQualified(path) ? path : null;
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
            report.AddRange(TaskbarCheck());
            File.WriteAllLines(Path.Combine(folder, "resultado.txt"), report.Prepend("ok"), System.Text.Encoding.UTF8);
        }
        catch (Exception ex)
        {
            File.WriteAllText(Path.Combine(folder, "resultado.txt"), ex.ToString());
            code = 1;
        }
        Shutdown(code);
    }

    /// <summary>Na máquina de compilação: esconde a barra num outro processo, encerra-o à força e confere a volta.</summary>
    private static IEnumerable<string> TaskbarCheck()
    {
        var temp = Path.Combine(Path.GetTempPath(), "lume-barra-" + Guid.NewGuid().ToString("n"));
        var before = Taskbar.State();
        var initial = Taskbar.Describe();
        yield return $"barra antes: visivel={Taskbar.Visible} estado={before} {initial}";
        using var child = System.Diagnostics.Process.Start(Environment.ProcessPath!, ["--teste-barra", temp]);
        if (child == null) throw new InvalidOperationException("Falha ao iniciar teste da barra.");
        bool Hidden() => !child.HasExited && !Taskbar.Visible && Taskbar.State() == before && Taskbar.Describe().Length > 0;
        bool first, repeated;
        try
        {
            Thread.Sleep(5000);
            first = Hidden();
            yield return $"barra após uma solicitação com verificação: visivel={Taskbar.Visible} estado={Taskbar.State()} {Taskbar.Describe()}";
            Thread.Sleep(9000);
            repeated = Hidden();
            yield return $"barra após repetir: visivel={Taskbar.Visible} estado={Taskbar.State()} {Taskbar.Describe()}";
        }
        finally { if (!child.HasExited) child.Kill(); }
        Thread.Sleep(5000);
        var restored = before == Taskbar.State() && initial == Taskbar.Describe();
        yield return $"barra depois de encerrar: visivel={Taskbar.Visible} estado={Taskbar.State()} {Taskbar.Describe()}";
        if (!first || !repeated || !restored)
            throw new InvalidOperationException("Ocultação ou restauração incompleta da barra.");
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
