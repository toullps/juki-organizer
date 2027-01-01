using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Lume.Desktop.Interop;

/// <summary>Volume de cada programa que está usando o dispositivo de som padrão (o mesmo do misturador do Windows).</summary>
internal static class AppVolumes
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class Enumerator { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevices
    {
        void EnumAudioEndpoints(int flow, uint states, out nint collection);
        void GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevice
    {
        void Activate(ref Guid id, uint context, nint parameters, [MarshalAs(UnmanagedType.IUnknown)] out object service);
    }

    // A ordem dos métodos segue as tabelas do Core Audio; os da interface base vêm primeiro.
    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IManager
    {
        void GetAudioSessionControl(nint session, uint flags, out nint control);
        void GetSimpleAudioVolume(nint session, uint flags, out nint volume);
        void GetSessionEnumerator(out ISessions sessions);
    }

    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ISessions
    {
        void GetCount(out int count);
        void GetSession(int index, out IControl session);
    }

    [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IControl
    {
        void GetState(out int state);
        void GetDisplayName(out nint name);
        void SetDisplayName(nint name, nint context);
        void GetIconPath(out nint path);
        void SetIconPath(nint path, nint context);
        void GetGroupingParam(out Guid grouping);
        void SetGroupingParam(nint grouping, nint context);
        void RegisterAudioSessionNotification(nint events);
        void UnregisterAudioSessionNotification(nint events);
        void GetSessionIdentifier(out nint id);
        void GetSessionInstanceIdentifier(out nint id);
        [PreserveSig] int GetProcessId(out uint process);
        [PreserveSig] int IsSystemSoundsSession();
    }

    [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IVolume
    {
        void SetMasterVolume(float level, nint context);
        void GetMasterVolume(out float level);
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, nint context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    internal sealed record App(string Name, string? Path, double Percent);

    public static List<App> Read()
    {
        var found = new Dictionary<string, App>(StringComparer.OrdinalIgnoreCase);
        Visit((name, path, volume) =>
        {
            volume.GetMasterVolume(out var level);
            found.TryAdd(name, new App(name, path, Math.Round(level * 100)));
        });
        return [.. found.Values.OrderBy(a => a.Name)];
    }

    public static void Set(string name, double percent) => Visit((app, _, volume) =>
    {
        if (string.Equals(app, name, StringComparison.OrdinalIgnoreCase))
        {
            volume.SetMasterVolume((float)Math.Clamp(percent / 100, 0, 1), 0);
            if (percent > 0) volume.SetMute(false, 0);
        }
    });

    private static void Visit(Action<string, string?, IVolume> visit)
    {
        var held = new List<object>();
        try
        {
            var devices = (IDevices)new Enumerator();
            held.Add(devices);
            devices.GetDefaultAudioEndpoint(0, 1, out var device);
            held.Add(device);
            var id = typeof(IManager).GUID;
            device.Activate(ref id, 23, 0, out var service);
            held.Add(service);
            ((IManager)service).GetSessionEnumerator(out var sessions);
            held.Add(sessions);
            sessions.GetCount(out var count);
            for (var i = 0; i < count; i++)
            {
                sessions.GetSession(i, out var session);
                held.Add(session);
                session.GetState(out var state);
                if (state == 2 || session.IsSystemSoundsSession() == 0 || session.GetProcessId(out var pid) < 0 || pid == 0) continue;
                if (Describe((int)pid) is var (name, path)) visit(name, path, (IVolume)session);
            }
        }
        catch (Exception e) when (e is COMException or InvalidCastException or UnauthorizedAccessException or ArgumentException) { }
        finally
        {
            held.Reverse();
            foreach (var item in held) Marshal.ReleaseComObject(item);
        }
    }

    private static (string Name, string? Path)? Describe(int pid)
    {
        try
        {
            using var process = Process.GetProcessById(pid);
            try
            {
                var path = process.MainModule?.FileName;
                var name = path == null ? null : FileVersionInfo.GetVersionInfo(path).FileDescription;
                return (string.IsNullOrWhiteSpace(name) ? process.ProcessName : name, path);
            }
            catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException or UnauthorizedAccessException) { return (process.ProcessName, null); }
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException) { return null; }
    }
}
