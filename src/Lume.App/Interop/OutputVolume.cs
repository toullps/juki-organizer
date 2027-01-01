using System.Runtime.InteropServices;

namespace Lume.Desktop.Interop;

/// <summary>Volume do dispositivo de reprodução padrão. Abrir o painel só consulta o estado.</summary>
internal static class OutputVolume
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class Devices { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevices
    {
        void EnumAudioEndpoints(int flow, uint states, out nint collection);
        void GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevice
    {
        void Activate(ref Guid id, uint context, nint parameters, [MarshalAs(UnmanagedType.Interface)] out IVolume volume);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IVolume
    {
        // A ordem dos métodos segue a tabela de IAudioEndpointVolume.
        void RegisterControlChangeNotify(nint callback);
        void UnregisterControlChangeNotify(nint callback);
        void GetChannelCount(out uint count);
        void SetMasterVolumeLevel(float db, nint context);
        void SetMasterVolumeLevelScalar(float value, nint context);
        void GetMasterVolumeLevel(out float db);
        void GetMasterVolumeLevelScalar(out float value);
        void SetChannelVolumeLevel(uint channel, float db, nint context);
        void SetChannelVolumeLevelScalar(uint channel, float value, nint context);
        void GetChannelVolumeLevel(uint channel, out float db);
        void GetChannelVolumeLevelScalar(uint channel, out float value);
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, nint context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    internal readonly record struct State(double Percent, bool Muted);

    public static State? Read() => Access(null, false);
    public static State? Set(double percent) => Access(Math.Clamp(percent, 0, 100), false);
    public static State? ToggleMute() => Access(null, true);

    private static State? Access(double? percent, bool toggle)
    {
        IDevices? devices = null;
        IDevice? device = null;
        IVolume? volume = null;
        try
        {
            devices = (IDevices)new Devices();
            devices.GetDefaultAudioEndpoint(0, 1, out device);
            var id = typeof(IVolume).GUID;
            device.Activate(ref id, 23, 0, out volume);
            if (toggle)
            {
                volume.GetMute(out var before);
                volume.SetMute(!before, 0);
            }
            if (percent.HasValue) volume.SetMasterVolumeLevelScalar((float)(percent.Value / 100), 0);
            volume.GetMasterVolumeLevelScalar(out var current);
            volume.GetMute(out var muted);
            return new State(Math.Round(current * 100), muted);
        }
        catch (Exception ex) when (ex is COMException or InvalidCastException or UnauthorizedAccessException
            or InvalidOperationException or ArgumentException or FileNotFoundException) { return null; }
        finally
        {
            if (volume != null) Marshal.ReleaseComObject(volume);
            if (device != null) Marshal.ReleaseComObject(device);
            if (devices != null) Marshal.ReleaseComObject(devices);
        }
    }
}
