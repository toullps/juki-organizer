namespace Lume.Desktop.Services;

/// <summary>Somente atalhos de aplicativos. A pesquisa não percorre documentos nem salva consultas.</summary>
internal static class AppCatalog
{
    private static Task<List<(string Name, string Target)>>? _reading;
    private static long _expires;

    public static Task<List<(string Name, string Target)>> Load()
    {
        if (_reading == null || _reading.IsCompleted && Environment.TickCount64 > _expires)
        {
            _expires = Environment.TickCount64 + 60_000;
            _reading = Task.Run(Read);
        }
        return _reading;
    }

    private static List<(string Name, string Target)> Read()
    {
        var result = new Dictionary<string, string>(StringComparer.CurrentCultureIgnoreCase);
        var options = new EnumerationOptions
        {
            IgnoreInaccessible = true, RecurseSubdirectories = true, MaxRecursionDepth = 8,
            AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.Offline | FileAttributes.Hidden | FileAttributes.System
        };
        foreach (var folder in new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.CommonPrograms })
        {
            try
            {
                var root = Environment.GetFolderPath(folder);
                if (string.IsNullOrEmpty(root)) continue;
                foreach (var path in Directory.EnumerateFiles(root, "*.lnk", options))
                    result.TryAdd(Path.GetFileNameWithoutExtension(path), path);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.Security.SecurityException) { }
        }
        // O AppsFolder também expõe apps empacotados que não têm arquivo .lnk.
        try
        {
            var type = Type.GetTypeFromProgID("Shell.Application");
            if (type != null)
            {
                dynamic shell = Activator.CreateInstance(type)!;
                dynamic folder = shell.NameSpace("shell:AppsFolder");
                foreach (dynamic app in folder.Items())
                {
                    string id = app.Path;
                    if (string.IsNullOrEmpty(id) || !id.Contains('!') || id.Any(c => !char.IsAsciiLetterOrDigit(c) &&
                        c is not ('!' or '_' or '-' or '.'))) continue;
                    string name = app.Name;
                    if (!string.IsNullOrWhiteSpace(name)) result.TryAdd(name, @"shell:AppsFolder\" + id);
                }
            }
        }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or UnauthorizedAccessException
            or Microsoft.CSharp.RuntimeBinder.RuntimeBinderException or InvalidCastException or System.Reflection.TargetInvocationException) { }
        return result.OrderBy(p => p.Key, StringComparer.CurrentCultureIgnoreCase).Select(p => (p.Key, p.Value)).ToList();
    }
}
