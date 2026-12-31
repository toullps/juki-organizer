using Lume.Core;
using Microsoft.Win32;

namespace Lume.Desktop.Services;

/// <summary>"Iniciar com o Windows": só a chave do usuário atual, reversível.</summary>
public static class Startup
{
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";

    public static bool Enabled
    {
        get { using var k = Registry.CurrentUser.OpenSubKey(RunKey); return k?.GetValue(Branding.DataFolder) is not null; }
        set
        {
            using var k = Registry.CurrentUser.CreateSubKey(RunKey);
            if (value) k.SetValue(Branding.DataFolder, $"\"{Environment.ProcessPath}\"");
            else k.DeleteValue(Branding.DataFolder, false);
        }
    }
}
