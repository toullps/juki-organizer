using System.Diagnostics;
using System.Windows.Media;
using Lume.Core;
using Lume.Desktop.Interop;

namespace Lume.Desktop.Services;

/// <summary>Abre os itens do dock e descobre quais já estão abertos.</summary>
public static class DockService
{
    public static bool IsLink(string target) =>
        Uri.TryCreate(target, UriKind.Absolute, out var u) && u.Scheme is "http" or "https";

    public static bool Exists(DockEntry e) => IsLink(e.Target) || File.Exists(e.Target) || Directory.Exists(e.Target);

    public static ImageSource? Icon(DockEntry e) => IsLink(e.Target) ? null : Native.ShellImage(e.Target);

    /// <summary>Executável por trás do atalho; null quando a associação seria ambígua (atalho com argumentos).</summary>
    public static string? Executable(string target)
    {
        if (target.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) return target;
        if (!target.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase)) return null;
        try
        {
            var type = Type.GetTypeFromProgID("WScript.Shell");
            if (type is null) return null;
            dynamic shell = Activator.CreateInstance(type)!;
            dynamic link = shell.CreateShortcut(target);
            string path = link.TargetPath, args = link.Arguments;
            return args.Length == 0 && path.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? path : null;
        }
        catch (Exception ex) when (ex is System.Runtime.InteropServices.COMException or Microsoft.CSharp.RuntimeBinder.RuntimeBinderException) { return null; }
    }

    private static readonly Dictionary<string, string?> Cache = [];

    public static string? CachedExecutable(string target)
    {
        if (!Cache.TryGetValue(target, out var exe)) Cache[target] = exe = Executable(target);
        return exe;
    }

    public static List<(IntPtr Hwnd, string Title)> Windows(DockEntry e)
    {
        if (CachedExecutable(e.Target) is not { } exe) return [];
        var processes = Process.GetProcessesByName(Path.GetFileNameWithoutExtension(exe));
        var ids = processes.Select(p => (uint)p.Id).ToHashSet();
        foreach (var p in processes) p.Dispose();
        return ids.Count == 0 ? [] : Native.WindowsOf(ids);
    }

    public static bool Launch(DockEntry e)
    {
        try
        {
            Process.Start(new ProcessStartInfo(e.Target) { UseShellExecute = true })?.Dispose();
            return true;
        }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or FileNotFoundException or InvalidOperationException) { return false; }
    }
}
