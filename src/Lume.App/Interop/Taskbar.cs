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
    private const int AutoHide = 1;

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

    private static bool _watched;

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

    public static bool Visible => Bars().Any(IsWindowVisible);

    /// <summary>Para o relatório da compilação.</summary>
    public static string Describe() => string.Join(" ", Bars().Select(b => $"[{b}:{IsWindowVisible(b)}]"));

    /// <summary>Pode ser chamado várias vezes: só age no que estiver diferente.</summary>
    public static void Hide(string folder)
    {
        try
        {
            if (!File.Exists(Marker(folder)))
            {
                Directory.CreateDirectory(folder);
                File.WriteAllText(Marker(folder), State().ToString()); // antes de mexer
            }
            Watchdog(folder);
            var state = State();
            if ((state & AutoHide) == 0) Set(state | AutoHide); // libera o espaço da barra
            foreach (var bar in Bars().Where(IsWindowVisible)) ShowWindow(bar, 0);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } // sem anotar o estado, não mexe
    }

    public static void Restore(string folder)
    {
        try
        {
            if (!File.Exists(Marker(folder))) return;
            var previous = int.TryParse(File.ReadAllText(Marker(folder)), out var s) ? s : 0;
            Set(previous);
            foreach (var bar in Bars()) ShowWindow(bar, 8); // mostrar sem tirar o foco
            File.Delete(Marker(folder));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>Um segundo processo do Lume espera este acabar e devolve a barra.</summary>
    private static void Watchdog(string folder)
    {
        if (_watched || Environment.ProcessPath is not { } exe) return;
        var start = new ProcessStartInfo(exe) { UseShellExecute = false };
        start.ArgumentList.Add("--vigia");
        start.ArgumentList.Add(Environment.ProcessId.ToString());
        start.ArgumentList.Add(folder);
        Process.Start(start)?.Dispose();
        _watched = true;
    }

    public static void Watch(int pid, string folder)
    {
        try { using var lume = Process.GetProcessById(pid); lume.WaitForExit(); }
        catch (ArgumentException) { } // já tinha saído
        Restore(folder);
    }
}
