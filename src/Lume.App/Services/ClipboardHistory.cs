using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace Lume.Desktop.Services;

/// <summary>Últimos textos copiados. Ficam só na memória e só enquanto a pessoa deixar ligado.</summary>
public sealed class ClipboardHistory : IDisposable
{
    [DllImport("user32.dll")] private static extern bool AddClipboardFormatListener(nint window);
    [DllImport("user32.dll")] private static extern bool RemoveClipboardFormatListener(nint window);

    private const int Update = 0x031D;
    private HwndSource? _source;
    public List<string> Items { get; } = [];
    public event Action? Changed;

    public void Enable(bool on)
    {
        if (on == (_source != null)) return;
        if (on)
        {
            _source = new HwndSource(new HwndSourceParameters("LumeClipboard") { ParentWindow = new nint(-3), Width = 0, Height = 0 });
            _source.AddHook(Hook);
            AddClipboardFormatListener(_source.Handle);
        }
        else
        {
            Dispose();
            Clear();
        }
    }

    public void Clear() { Items.Clear(); Changed?.Invoke(); }
    public void Remove(string text) { Items.Remove(text); Changed?.Invoke(); }

    private nint Hook(nint window, int message, nint w, nint l, ref bool handled)
    {
        if (message != Update) return 0;
        try
        {
            var data = Clipboard.GetDataObject();
            // Gerenciadores de senha marcam o que não pode ser guardado; respeitar.
            if (data == null || data.GetDataPresent("ExcludeClipboardContentFromMonitorProcessing") ||
                Refused(data, "CanIncludeInClipboardHistory")) return 0;
            if (data.GetData(DataFormats.UnicodeText) is not string { Length: > 0 and <= 20000 } text || string.IsNullOrWhiteSpace(text)) return 0;
            Items.Remove(text);
            Items.Insert(0, text);
            if (Items.Count > 20) Items.RemoveRange(20, Items.Count - 20);
            Changed?.Invoke();
        }
        catch (Exception e) when (e is COMException or IOException or OutOfMemoryException) { }
        return 0;
    }

    private static bool Refused(IDataObject data, string format) =>
        data.GetDataPresent(format) && data.GetData(format) is MemoryStream stream && stream.ToArray().All(b => b == 0);

    public void Dispose()
    {
        if (_source == null) return;
        RemoveClipboardFormatListener(_source.Handle);
        _source.Dispose();
        _source = null;
    }
}
