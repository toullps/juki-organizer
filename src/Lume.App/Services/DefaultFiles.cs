using Microsoft.Win32;

namespace Lume.Desktop.Services;

/// <summary>
/// Faz pastas, unidades e Win+E abrirem no Arquivos do Lume, só para o usuário atual.
/// Tudo o que é escrito fica em chaves próprias e é apagado ao desligar.
/// </summary>
internal static class DefaultFiles
{
    private const string Root = @"Software\Classes\";
    private const string Verb = "abrirnolume";
    private const string WinE = Root + @"CLSID\{52205fd8-5dfb-447d-801a-d0b52f2e83e1}";
    private static readonly string[] Types = ["Directory", "Drive"];

    public static bool Apply(bool enable, string dataFolder)
    {
        try
        {
            if (enable) Enable(dataFolder); else Disable();
            return true;
        }
        catch (Exception e) when (e is UnauthorizedAccessException or IOException or System.Security.SecurityException) { return false; }
    }

    private static void Enable(string dataFolder)
    {
        var exe = Environment.ProcessPath!;
        WriteRestore(dataFolder);
        foreach (var type in Types)
        {
            using var shell = Registry.CurrentUser.CreateSubKey(Root + type + @"\shell");
            using var command = shell.CreateSubKey(Verb + @"\command");
            command.SetValue("", $"\"{exe}\" --abrir \"%1\"");
            shell.SetValue("", Verb);
        }
        using var explorer = Registry.CurrentUser.CreateSubKey(WinE + @"\shell\opennewwindow\command");
        explorer.SetValue("", $"\"{exe}\" --abrir");
        explorer.SetValue("DelegateExecute", "");
    }

    private static void Disable()
    {
        foreach (var type in Types)
        {
            using var shell = Registry.CurrentUser.OpenSubKey(Root + type + @"\shell", true);
            if (shell == null) continue;
            if (shell.GetValue("") as string == Verb) shell.DeleteValue("", false);
            shell.DeleteSubKeyTree(Verb, false);
        }
        bool ours;
        using (var command = Registry.CurrentUser.OpenSubKey(WinE + @"\shell\opennewwindow\command"))
            ours = (command?.GetValue("") as string)?.Contains("--abrir") == true;
        if (ours) Registry.CurrentUser.DeleteSubKeyTree(WinE, false);
    }

    /// <summary>Saída de emergência: desfaz tudo mesmo que o Lume não abra mais.</summary>
    private static void WriteRestore(string dataFolder)
    {
        Directory.CreateDirectory(dataFolder);
        var lines = new List<string> { "@echo off" };
        foreach (var type in Types)
        {
            lines.Add($"reg delete \"HKCU\\{Root}{type}\\shell\" /ve /f");
            lines.Add($"reg delete \"HKCU\\{Root}{type}\\shell\\{Verb}\" /f");
        }
        lines.Add($"reg delete \"HKCU\\{WinE}\" /f");
        File.WriteAllLines(Path.Combine(dataFolder, "restaurar-explorador.cmd"), lines);
    }
}
