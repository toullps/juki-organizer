using System.Drawing;
using System.Drawing.Drawing2D;
using Lume.Core;
using Lume.Desktop.Interop;
using Forms = System.Windows.Forms;

namespace Lume.Desktop.Services;

public sealed class TrayIcon : IDisposable
{
    private readonly Forms.NotifyIcon _icon;
    private readonly IntPtr _handle;

    public TrayIcon(Shell shell)
    {
        // Ícone próprio: uma luz pêssego sobre a água.
        using var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using var night = new SolidBrush(Color.FromArgb(0x18, 0x23, 0x2F));
            using var light = new SolidBrush(Color.FromArgb(0xFF, 0xC1, 0xAA));
            g.FillEllipse(night, 0, 0, 31, 31);
            g.FillEllipse(light, 10, 6, 12, 12);
            g.FillRectangle(light, 8, 22, 16, 2);
            g.FillRectangle(light, 12, 26, 8, 2);
        }
        _handle = bmp.GetHicon();

        var menu = new Forms.ContextMenuStrip();
        menu.Items.Add("Mostrar ou ocultar widgets", null, (_, _) => shell.ToggleWidgets());
        menu.Items.Add("Editar posição", null, (_, _) => shell.BeginEdit());
        menu.Items.Add("Abrir faixa superior", null, (_, _) => shell.OpenTopBar());
        menu.Items.Add("Central do Lume", null, (_, _) => shell.OpenHub());
        menu.Items.Add("Configurações", null, (_, _) => shell.OpenPanel());
        menu.Items.Add("Recuperar janelas", null, (_, _) => shell.Recover());
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add("Sair", null, (_, _) => shell.Quit());

        _icon = new Forms.NotifyIcon { Icon = Icon.FromHandle(_handle), Text = Branding.FullName, ContextMenuStrip = menu, Visible = true };
        _icon.MouseClick += (_, e) => { if (e.Button == Forms.MouseButtons.Left) shell.OpenPanel(); };
    }

    public void Notify(string text) => _icon.ShowBalloonTip(5000, Branding.AppName, text, Forms.ToolTipIcon.None);

    public void Dispose()
    {
        _icon.Visible = false;
        _icon.Dispose();
        Native.DestroyIcon(_handle);
    }
}
