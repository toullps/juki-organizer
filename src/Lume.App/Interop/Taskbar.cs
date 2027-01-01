using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Lume.Desktop.Interop;

/// <summary>
/// Esconde e devolve a barra do Windows. O estado anterior fica num arquivo: enquanto ele existir,
/// há algo a restaurar, mesmo que o Lume tenha sido encerrado à força.
/// </summary>
public static class Taskbar
{
    private const uint GetState = 4, SetState = 10;


    [StructLayout(LayoutKind.Sequential)]
    private struct BarData
    {
        public int Size;
        public IntPtr Window;
        public uint Callback, Edge;
        public int Left, Top, Right, Bottom;
        public IntPtr Param;
    }

    [DllImport("shell32.dll")] private static extern IntPtr SHAppBarMessage(uint message, ref BarData data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string? title);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int command);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);

    private static Process? _guard;

    private static string Marker(string folder) => Path.Combine(folder, "barra-windows.txt");

    private static IEnumerable<IntPtr> Bars()
    {
        foreach (var cls in new[] { "Shell_TrayWnd", "Shell_SecondaryTrayWnd" })
            for (var h = FindWindowEx(IntPtr.Zero, IntPtr.Zero, cls, null); h != IntPtr.Zero; h = FindWindowEx(IntPtr.Zero, h, cls, null))
                yield return h;
    }

    private static BarData Data() => new() { Size = Marshal.SizeOf<BarData>(), Window = Bars().FirstOrDefault() };

    public static int State() { var d = Data(); return (int)SHAppBarMessage(GetState, ref d); }

    private static void Set(int state) { var d = Data(); d.Param = state; SHAppBarMessage(SetState, ref d); }

    public static bool Protected => !_stopped && _guard is { HasExited: false } && PrimaryReady();
    public static bool Visible => Bars().Any(IsWindowVisible);

    /// <summary>Para o relatório da compilação.</summary>
    public static string Describe() => string.Join(" ", Bars().OrderBy(b => b.ToInt64()).Select(b => $"[{b}:{IsWindowVisible(b)}]"));

    private sealed record Snapshot(int Owner, [property: System.Text.Json.Serialization.JsonRequired] int State, Dictionary<long, bool> Bars)
    {
        public bool RestoreFlags { get; init; } = true;
    }
    private static int _generation;
    private static volatile bool _stopped;
    public static void Stop(string folder) { _stopped = true; Restore(folder); }
    private static Task<bool>? _pending;
    private static readonly Mutex Gate = new(false, @"Local\Lume.Taskbar");

    private static bool Locked(Func<bool> work)
    {
        try { if (!Gate.WaitOne(1500)) return false; }
        catch (AbandonedMutexException) { }
        try { return work(); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.Text.Json.JsonException
            or System.ComponentModel.Win32Exception or InvalidOperationException) { return false; }
        finally { Gate.ReleaseMutex(); }
    }

    private static Snapshot Read(string path)
    {
        var raw = File.ReadAllText(path);
        // O formato antigo guardava apenas os bits de estado.
        var saved = int.TryParse(raw, out var old) ? new Snapshot(0, old, new())
            : System.Text.Json.JsonSerializer.Deserialize<Snapshot>(raw);
        if (saved is not { State: >= 0 and <= 3, Bars: not null } ||
            ((saved.Owner <= 0 || saved.Bars.Count == 0) && !int.TryParse(raw, out _))) throw new IOException("Registro de barra inválido.");
        return saved;
    }

    private static bool PrimaryReady() => FindWindowEx(0, 0, "Shell_TrayWnd", null) != 0;

    // Um alerta pode mostrar a barra sem mudar a janela em primeiro plano.
    // Não iniciar uma sessão de ocultação a partir de uma notificação atrasada.
    public static bool Rehide(string folder) => Locked(() =>
        !_stopped && File.Exists(Marker(folder)) && Request(folder));

    // Só exibir a barra principal por solicitação explícita. O registro original
    // e o vigia continuam válidos, inclusive se o processo cair com a bandeja aberta.
    public static bool ShowTray(string folder) => Locked(() =>
    {
        var path = Marker(folder);
        if (!Protected || !File.Exists(path)) return false;
        var snapshot = Read(path);
        var primary = FindWindowEx(0, 0, "Shell_TrayWnd", null);
        if (snapshot.Owner != Environment.ProcessId || primary == 0 ||
            !snapshot.Bars.ContainsKey(primary.ToInt64())) return false;
        ShowWindow(primary, 8);
        return IsWindowVisible(primary);
    });

    private static void HideBar(IntPtr bar)
    {
        // Ocultar sem ativar nem mover a janela da barra.
        const uint hide = 0x80, noOwnerZOrder = 0x200;
        if (!Native.SetWindowPos(bar, 0, 0, 0, 0, 0, hide | noOwnerZOrder | Native.SWP_NOSIZE |
            Native.SWP_NOMOVE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE) || IsWindowVisible(bar))
            ShowWindow(bar, 0);
    }

    private static bool Request(string folder, bool? releaseSpace = null)
    {
        if (!PrimaryReady()) return false;
        var path = Marker(folder);
        var exists = File.Exists(path);
        var saved = exists ? Read(path) : new Snapshot(Environment.ProcessId, State(), new()) { RestoreFlags = releaseSpace == true };
        if (saved.Owner != Environment.ProcessId || saved.State is < 0 or > 3 ||
            (releaseSpace.HasValue && saved.RestoreFlags != releaseSpace.Value)) return false;
        var bars = Bars().ToArray();
        if (bars.Length == 0) return false;
        var changed = !exists;
        foreach (var bar in bars) changed |= saved.Bars.TryAdd(bar.ToInt64(), IsWindowVisible(bar));
        if (changed)
        {
            Directory.CreateDirectory(folder);
            File.WriteAllText(path + ".tmp", System.Text.Json.JsonSerializer.Serialize(saved));
            File.Move(path + ".tmp", path, true);
        }
        if (_guard is not { HasExited: false })
        {
            if (Environment.ProcessPath is not { } exe) return false;
            _guard?.Dispose();
            var start = new ProcessStartInfo(exe) { UseShellExecute = false };
            start.ArgumentList.Add("--vigia");
            start.ArgumentList.Add(Environment.ProcessId.ToString());
            start.ArgumentList.Add(folder);
            _guard = Process.Start(start);
            if (_guard is null) return false;
        }
        // Somente depois de persistir o estado anterior e iniciar o vigia.
        if (saved.RestoreFlags && (State() & 1) == 0) Set(saved.State | 1);
        foreach (var bar in bars.Where(IsWindowVisible)) HideBar(bar);
        return true;
    }

    // O Explorer pode recriar ou reapresentar a barra após um aviso.
    public static Task<bool> Hide(string folder, bool releaseSpace = false) =>
        _pending is { IsCompleted: false } ? _pending : (_pending = Settle(folder, Interlocked.Increment(ref _generation), releaseSpace));

    private static async Task<bool> Settle(string folder, int generation, bool releaseSpace)
    {
        var stable = 0;
        foreach (var delay in new[] { 60, 120, 180, 250, 350, 450, 600, 750 })
        {
            if (!Locked(() => !_stopped && generation == _generation && Request(folder, releaseSpace))) break;
            await Task.Delay(delay);
            if (generation != Volatile.Read(ref _generation)) return false;
            if (PrimaryReady() && !Visible && (!releaseSpace || (State() & 1) != 0) && _guard is { HasExited: false })
            {
                if (++stable == 3) return true;
            }
            else stable = 0;
        }
        if (generation == _generation) Restore(folder);
        return false;
    }

    public static bool Restore(string folder, int? owner = null)
    {
        Interlocked.Increment(ref _generation);
        _pending = null;
        return Locked(() =>
        {
            var path = Marker(folder);
            if (!File.Exists(path)) return true;
            var saved = Read(path);
            if (owner.HasValue && saved.Owner != owner) return true;
            if (!PrimaryReady()) return false;
            // Restaurar se a sessão usou a opção de liberar a área ou o formato antigo.
            if (saved.RestoreFlags && State() != saved.State) Set(saved.State);
            foreach (var bar in Bars())
            {
                var show = saved.Bars.GetValueOrDefault(bar.ToInt64(), true);
                if (IsWindowVisible(bar) != show) ShowWindow(bar, show ? 8 : 0);
                if (IsWindowVisible(bar) != show) return false;
            }
            if (!PrimaryReady() || (saved.RestoreFlags && State() != saved.State)) return false;
            File.Delete(path);
            return true;
        });
    }

    public static void Watch(int pid, string folder)
    {
        try { using var lume = Process.GetProcessById(pid); lume.WaitForExit(); }
        catch (ArgumentException) { }
        for (var i = 0; i < 20 && !Restore(folder, pid); i++) Thread.Sleep(500);
    }
}
