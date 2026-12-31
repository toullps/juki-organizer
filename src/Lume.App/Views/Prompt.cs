using System.Windows;
using System.Windows.Controls;

namespace Lume.Desktop.Views;

/// <summary>Caixa de texto simples (renomear, adicionar link).</summary>
public static class Prompt
{
    public static string? Ask(string title, string initial = "")
    {
        var box = new TextBox { Text = initial };
        var ok = new Button { Content = "Salvar", IsDefault = true, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 12, 0, 0) };
        ok.SetResourceReference(FrameworkElement.StyleProperty, "Primary");
        var panel = new StackPanel { Margin = new Thickness(18) };
        panel.Children.Add(box);
        panel.Children.Add(ok);
        var window = new Window
        {
            Title = title, Content = panel, Width = 380, SizeToContent = SizeToContent.Height,
            WindowStartupLocation = WindowStartupLocation.CenterScreen, ResizeMode = ResizeMode.NoResize,
        };
        window.SetResourceReference(Control.BackgroundProperty, "SurfaceBrush");
        ok.Click += (_, _) => window.DialogResult = true;
        window.Loaded += (_, _) => { box.Focus(); box.SelectAll(); };
        window.PreviewKeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Escape) window.Close(); };
        return window.ShowDialog() == true ? box.Text.Trim() : null;
    }
}
