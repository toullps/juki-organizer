using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Lume.Core;

namespace Lume.Desktop.Interop;

/// <summary>Todas as chamadas Win32 ficam aqui.</summary>
internal static class Native
{
    public const int GWL_EXSTYLE = -20;
    public const long WS_EX_TOOLWINDOW = 0x80;
    public const int WM_WINDOWPOSCHANGING = 0x46, WM_DISPLAYCHANGE = 0x7E;
    public const uint SWP_NOSIZE = 1, SWP_NOMOVE = 2, SWP_NOZORDER = 4, SWP_NOACTIVATE = 0x10;
    public static readonly IntPtr HWND_BOTTOM = new(1), HWND_TOPMOST = new(-1), HWND_NOTOPMOST = new(-2);

    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int Cx, Cy; }
    [StructLayout(LayoutKind.Sequential)] public struct WINDOWPOS { public IntPtr Hwnd, InsertAfter; public int X, Y, Cx, Cy; public uint Flags; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct MONITORINFOEX
    {
        public int Size; public RECT Monitor, Work; public uint Flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Device;
    }
    [StructLayout(LayoutKind.Sequential)] private struct BITMAP { public int Type, Width, Height, WidthBytes; public ushort Planes, BitsPixel; public IntPtr Bits; }
    [StructLayout(LayoutKind.Sequential)]
    private struct BITMAPINFOHEADER
    {
        public uint Size; public int Width, Height; public ushort Planes, BitCount;
        public uint Compression, SizeImage; public int XPpm, YPpm; public uint ClrUsed, ClrImportant;
    }

    private delegate bool MonitorProc(IntPtr monitor, IntPtr hdc, IntPtr rect, IntPtr data);
    private delegate bool WindowProc(IntPtr hwnd, IntPtr data);
    public delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);

    [DllImport("user32.dll")] private static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr clip, MonitorProc proc, IntPtr data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFOEX info);
    [DllImport("shcore.dll")] private static extern int GetDpiForMonitor(IntPtr monitor, int type, out uint x, out uint y);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr hwnd, int index, IntPtr value);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, StringBuilder s, int n);
    [DllImport("user32.dll")] private static extern bool EnumWindows(WindowProc proc, IntPtr data);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll")] public static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEventProc proc, uint pid, uint thread, uint flags);
    [DllImport("user32.dll")] public static extern bool UnhookWinEvent(IntPtr hook);
    [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr icon);

    public static List<MonitorArea> Monitors(bool physicalBounds = false)
    {
        var list = new List<MonitorArea>();
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (m, _, _, _) =>
        {
            var info = new MONITORINFOEX { Size = Marshal.SizeOf<MONITORINFOEX>() };
            if (!GetMonitorInfo(m, ref info)) return true;
            var scale = GetDpiForMonitor(m, 0, out var dpi, out _) == 0 ? dpi / 96.0 : 1.0;
            var w = physicalBounds ? info.Monitor : info.Work;
            list.Add(new MonitorArea(info.Device, new Box(w.Left, w.Top, w.Right - w.Left, w.Bottom - w.Top), scale, (info.Flags & 1) != 0));
            return true;
        }, IntPtr.Zero);
        return list;
    }

    public static string ClassName(IntPtr hwnd) { var s = new StringBuilder(128); GetClassName(hwnd, s, s.Capacity); return s.ToString(); }
    [DllImport("user32.dll")] private static extern IntPtr GetShellWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string? cls, string? title);

    /// <summary>
    /// Onde pôr um widget para ficar atrás dos apps, mas na frente dos ícones da área de trabalho.
    /// Zero = topo da faixa comum; null = já está no lugar.
    /// </summary>
    public static IntPtr? JustAboveDesktop(IntPtr self)
    {
        var host = GetShellWindow();
        EnumWindows((h, _) =>
        {
            if (FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null) == IntPtr.Zero) return true;
            host = h;
            return false;
        }, IntPtr.Zero);
        if (host == IntPtr.Zero) return HWND_BOTTOM;
        var previous = GetWindow(host, 3); // GW_HWNDPREV
        if (previous == self) return null;
        if (previous == IntPtr.Zero || ((long)GetWindowLongPtr(previous, GWL_EXSTYLE) & 0x8) != 0) return IntPtr.Zero; // WS_EX_TOPMOST
        return previous;
    }

    [DllImport("user32.dll")] private static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);
    [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr hwnd);

    public static bool IsDesktop(IntPtr hwnd) => ClassName(hwnd) is "Progman" or "WorkerW";

    /// <summary>A janela ativa cobre um monitor inteiro (jogo, vídeo em tela cheia)?</summary>
    public static bool ForegroundIsFullscreen(IntPtr widget)
    {
        var h = GetForegroundWindow();
        if (h == IntPtr.Zero || IsDesktop(h) || ClassName(h) == "Shell_TrayWnd") return false;
        GetWindowThreadProcessId(h, out var pid);
        if (pid == Environment.ProcessId || (IsZoomed(h) && ((long)GetWindowLongPtr(h, -16) & 0x00C00000) != 0) || !GetWindowRect(h, out var r)) return false;
        var target = MonitorFromWindow(widget, 2);
        var full = false;
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (m, _, _, _) =>
        {
            var info = new MONITORINFOEX { Size = Marshal.SizeOf<MONITORINFOEX>() };
            if (m == target && GetMonitorInfo(m, ref info))
                full |= r.Left <= info.Monitor.Left && r.Top <= info.Monitor.Top && r.Right >= info.Monitor.Right && r.Bottom >= info.Monitor.Bottom;
            return true;
        }, IntPtr.Zero);
        return full;
    }

    /// <summary>Janelas principais visíveis dos processos informados.</summary>
    public static List<(IntPtr Hwnd, string Title)> WindowsOf(HashSet<uint> pids)
    {
        var list = new List<(IntPtr, string)>();
        EnumWindows((h, _) =>
        {
            GetWindowThreadProcessId(h, out var pid);
            if (!pids.Contains(pid) || !IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true;
            if (((long)GetWindowLongPtr(h, GWL_EXSTYLE) & WS_EX_TOOLWINDOW) != 0) return true;
            var s = new StringBuilder(256);
            GetWindowText(h, s, s.Capacity);
            if (s.Length > 0) list.Add((h, s.ToString()));
            return true;
        }, IntPtr.Zero);
        return list;
    }

    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out int value, int size);
    [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder name, ref int size);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    [DllImport("user32.dll")] private static extern void keybd_event(byte key, byte scan, uint flags, IntPtr extra);

    private static string? ProcessPath(uint pid)
    {
        var h = OpenProcess(0x1000, false, pid); // consulta limitada
        if (h == IntPtr.Zero) return null;
        var name = new StringBuilder(1024);
        var size = name.Capacity;
        var ok = QueryFullProcessImageName(h, 0, name, ref size);
        CloseHandle(h);
        return ok ? name.ToString() : null;
    }

    /// <summary>Janelas que apareceriam na barra de tarefas, com o executável de cada uma.</summary>
    public static List<(IntPtr Hwnd, string Title, string Path)> AppWindows()
    {
        var list = new List<(IntPtr, string, string)>();
        EnumWindows((h, _) =>
        {
            if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true;
            if (((long)GetWindowLongPtr(h, GWL_EXSTYLE) & WS_EX_TOOLWINDOW) != 0 || IsDesktop(h)) return true;
            if (DwmGetWindowAttribute(h, 14, out var cloaked, 4) == 0 && cloaked != 0) return true; // UWP suspensa ou outra área virtual
            GetWindowThreadProcessId(h, out var pid);
            if (pid == Environment.ProcessId) return true;
            var s = new StringBuilder(256);
            GetWindowText(h, s, s.Capacity);
            if (s.Length > 0 && ProcessPath(pid) is { } path) list.Add((h, s.ToString(), path));
            return true;
        }, IntPtr.Zero);
        return list;
    }

    /// <summary>Envia Win (+ tecla): abre o menu Iniciar ou as configurações rápidas do próprio Windows.</summary>
    public static void WindowsKey(byte key = 0)
    {
        keybd_event(0x5B, 0, 0, IntPtr.Zero);
        if (key != 0) { keybd_event(key, 0, 0, IntPtr.Zero); keybd_event(key, 0, 2, IntPtr.Zero); }
        keybd_event(0x5B, 0, 2, IntPtr.Zero);
    }

    [DllImport("user32.dll", EntryPoint = "PostMessageW", SetLastError = true)]
    private static extern bool PostMessage(IntPtr hwnd, uint message, nint wParam, nint lParam);

    public static bool RequestClose(IntPtr hwnd, uint expectedPid)
    {
        if (hwnd == 0 || expectedPid == 0 || expectedPid == Environment.ProcessId) return false;
        GetWindowThreadProcessId(hwnd, out var current);
        // WM_CLOSE permite que o aplicativo peça para salvar ou cancele o fechamento.
        return current == expectedPid && PostMessage(hwnd, 0x0010, 0, 0);
    }

    public static void Minimize(nint hwnd) => PostMessage(hwnd, 0x0112, 0xF020, 0); // WM_SYSCOMMAND, SC_MINIMIZE


    public static void Activate(IntPtr hwnd)
    {
        if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
        SetForegroundWindow(hwnd);
    }

    // ---- ícones reais dos atalhos ----
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr bitmap); }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    private static extern void SHCreateItemFromParsingName(string path, IntPtr bind, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory item);
    [DllImport("gdi32.dll")] private static extern int GetObject(IntPtr obj, int size, out BITMAP bm);
    [DllImport("gdi32.dll")] private static extern int GetDIBits(IntPtr hdc, IntPtr bmp, uint start, uint lines, byte[] bits, ref BITMAPINFOHEADER info, uint usage);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
    [DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr hwnd, IntPtr hdc);

    public static ImageSource? ShellImage(string path, int pixels = 96)
    {
        IntPtr bmp = IntPtr.Zero;
        try
        {
            var iid = typeof(IShellItemImageFactory).GUID;
            SHCreateItemFromParsingName(path, IntPtr.Zero, ref iid, out var factory);
            var hr = factory.GetImage(new SIZE { Cx = pixels, Cy = pixels }, 0, out bmp);
            Marshal.ReleaseComObject(factory);
            if (hr != 0 || GetObject(bmp, Marshal.SizeOf<BITMAP>(), out var bm) == 0) return null;
            var header = new BITMAPINFOHEADER { Size = 40, Width = bm.Width, Height = -bm.Height, Planes = 1, BitCount = 32 };
            var data = new byte[bm.Width * bm.Height * 4];
            var dc = GetDC(IntPtr.Zero);
            var lines = GetDIBits(dc, bmp, 0, (uint)bm.Height, data, ref header, 0);
            ReleaseDC(IntPtr.Zero, dc);
            if (lines == 0) return null;
            var alpha = false;
            for (var i = 3; i < data.Length && !alpha; i += 4) alpha = data[i] != 0;
            var img = BitmapSource.Create(bm.Width, bm.Height, 96, 96, alpha ? PixelFormats.Pbgra32 : PixelFormats.Bgr32, null, data, bm.Width * 4);
            img.Freeze();
            return img;
        }
        catch (Exception e) when (e is COMException or FileNotFoundException or ArgumentException) { return null; }
        finally { if (bmp != IntPtr.Zero) DeleteObject(bmp); }
    }

    // ---- DPAPI: o token de sessão só abre nesta conta do Windows ----
    [StructLayout(LayoutKind.Sequential)] private struct BLOB { public int Size; public IntPtr Data; }
    [DllImport("crypt32.dll", SetLastError = true)] private static extern bool CryptProtectData(ref BLOB input, string? desc, IntPtr entropy, IntPtr reserved, IntPtr prompt, int flags, out BLOB output);
    [DllImport("crypt32.dll", SetLastError = true)] private static extern bool CryptUnprotectData(ref BLOB input, IntPtr desc, IntPtr entropy, IntPtr reserved, IntPtr prompt, int flags, out BLOB output);
    [DllImport("kernel32.dll")] private static extern IntPtr LocalFree(IntPtr mem);

    public static byte[]? Dpapi(byte[] data, bool protect)
    {
        var input = new BLOB { Size = data.Length, Data = Marshal.AllocHGlobal(data.Length) };
        try
        {
            Marshal.Copy(data, 0, input.Data, data.Length);
            BLOB output;
            var ok = protect
                ? CryptProtectData(ref input, null, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, 1, out output)
                : CryptUnprotectData(ref input, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, 1, out output);
            if (!ok) return null;
            var result = new byte[output.Size];
            Marshal.Copy(output.Data, result, 0, output.Size);
            LocalFree(output.Data);
            return result;
        }
        finally { Marshal.FreeHGlobal(input.Data); }
    }
}

internal sealed class DpapiProtector : ISecretProtector
{
    public string Protect(string plain) =>
        Convert.ToBase64String(Native.Dpapi(Encoding.UTF8.GetBytes(plain), true) ?? throw new JukiException("O Windows não protegeu a sessão."));
    public string? Unprotect(string cipher)
    {
        try { return Native.Dpapi(Convert.FromBase64String(cipher), false) is { } b ? Encoding.UTF8.GetString(b) : null; }
        catch (FormatException) { return null; }
    }
}
