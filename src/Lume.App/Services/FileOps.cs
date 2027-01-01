using System.Collections.Specialized;
using System.Runtime.InteropServices;
using System.Windows;

namespace Lume.Desktop.Services;

/// <summary>
/// Operações de arquivo pelas rotinas do próprio Windows: a janela de progresso, o aviso de nomes repetidos,
/// a Lixeira e o desfazer são os mesmos do Explorador.
/// </summary>
internal static class FileOps
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Operation
    {
        public nint Window;
        public uint Function;
        public nint From;
        public nint To;
        public ushort Flags;
        public int Aborted;
        public nint Mappings;
        public string? Title;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SHFileOperationW(ref Operation operation);

    private const uint Move = 1, Copy = 2, Delete = 3, Rename = 4;
    private const ushort AllowUndo = 0x40, RenameOnCollision = 0x8, NukeWarning = 0x4000, NoConfirm = 0x10;

    private static bool Run(nint window, uint function, IEnumerable<string> from, string? to, ushort flags)
    {
        var source = Marshal.StringToHGlobalUni(string.Join('\0', from) + "\0\0");
        var target = to == null ? 0 : Marshal.StringToHGlobalUni(to + "\0\0");
        try
        {
            var operation = new Operation { Window = window, Function = function, From = source, To = target, Flags = flags };
            return SHFileOperationW(ref operation) == 0 && operation.Aborted == 0;
        }
        finally
        {
            Marshal.FreeHGlobal(source);
            if (target != 0) Marshal.FreeHGlobal(target);
        }
    }

    public static bool Transfer(nint window, IReadOnlyList<string> sources, string folder, bool move)
    {
        if (sources.Count == 0) return false;
        var same = sources.All(s => string.Equals(Path.GetDirectoryName(s), Path.TrimEndingDirectorySeparator(folder), StringComparison.OrdinalIgnoreCase));
        if (same && move) return false;
        return Run(window, move ? Move : Copy, sources, folder, (ushort)(AllowUndo | (same ? RenameOnCollision : 0)));
    }

    /// <summary>Para a Lixeira sem perguntar; exclusão definitiva usa a confirmação do Windows.</summary>
    public static bool Remove(nint window, IReadOnlyList<string> paths, bool permanent) =>
        paths.Count > 0 && Run(window, Delete, paths, null, permanent ? (ushort)0 : (ushort)(AllowUndo | NukeWarning | NoConfirm));

    public static bool RenameTo(nint window, string path, string name)
    {
        if (name.Length == 0 || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) return false;
        return Run(window, Rename, [path], Path.Combine(Path.GetDirectoryName(path)!, name), AllowUndo);
    }

    public static string NewFolder(string parent)
    {
        var path = Path.Combine(parent, "Nova pasta");
        for (var i = 2; Directory.Exists(path) || File.Exists(path); i++) path = Path.Combine(parent, $"Nova pasta ({i})");
        Directory.CreateDirectory(path);
        return path;
    }

    // Área de transferência no mesmo formato do Explorador, para copiar e colar entre os dois.
    public static void ToClipboard(IReadOnlyList<string> paths, bool cut)
    {
        var data = new DataObject();
        var list = new StringCollection();
        list.AddRange([.. paths]);
        data.SetFileDropList(list);
        data.SetData("Preferred DropEffect", new MemoryStream(BitConverter.GetBytes(cut ? 2 : 5)));
        Clipboard.SetDataObject(data, true);
    }

    public static (List<string> Paths, bool Cut) FromClipboard()
    {
        if (!Clipboard.ContainsFileDropList()) return ([], false);
        var cut = Clipboard.GetData("Preferred DropEffect") is MemoryStream effect && (effect.ToArray() is [var first, ..]) && (first & 2) != 0;
        return ([.. Clipboard.GetFileDropList().Cast<string>()], cut);
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Execute
    {
        public int Size; public uint Mask; public nint Window; public string Verb; public string File;
        public string? Parameters; public string? Directory; public int Show; public nint Instance; public nint IdList;
        public string? Class; public nint ClassKey; public uint HotKey; public nint Icon; public nint Process;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool ShellExecuteExW(ref Execute info);

    public static bool Properties(nint window, string path)
    {
        var info = new Execute { Size = Marshal.SizeOf<Execute>(), Mask = 0xC, Window = window, Verb = "properties", File = path, Show = 5 };
        return ShellExecuteExW(ref info);
    }

    public static void OpenWith(string path) =>
        System.Diagnostics.Process.Start("rundll32.exe", $"shell32.dll,OpenAs_RunDLL {path}")?.Dispose();
}
