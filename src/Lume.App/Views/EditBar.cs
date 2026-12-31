using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Lume.Core;
using Lume.Desktop.Services;

namespace Lume.Desktop.Views;

/// <summary>Barra da edição de posição.</summary>
public sealed class EditBar : Window
{
    private readonly Dictionary<string, Button> _picks = [];

    public EditBar(Shell shell)
    {
        Title = "Editar posição";
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        Topmost = true;
        ShowInTaskbar = false;
        SizeToContent = SizeToContent.WidthAndHeight;
        SetResourceReference(FontFamilyProperty, "UiFont");

        var row = new StackPanel { Orientation = Orientation.Horizontal };
        Button Make(string text, Action run)
        {
            var b = new Button { Content = text, Margin = new Thickness(3, 0, 3, 0) };
            b.Click += (_, _) => run();
            row.Children.Add(b);
            return b;
        }
        foreach (var (id, name) in new[] { (AppSettings.Clock, "Relógio"), (AppSettings.Today, "Hoje"), (AppSettings.Dock, "Dock") })
            _picks[id] = Make(name, () => shell.Select(id));
        var grid = new CheckBox { Content = "Alinhar à grade", IsChecked = shell.SnapToGrid, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(14, 0, 10, 0) };
        grid.Click += (_, _) => shell.SnapToGrid = grid.IsChecked == true;
        row.Children.Add(grid);
        Make("Cancelar", () => shell.EndEdit(false));
        var done = Make("Concluir", () => shell.EndEdit(true));
        done.SetResourceReference(StyleProperty, "Primary");

        var card = new Border { Child = row, Margin = new Thickness(14) };
        card.SetResourceReference(StyleProperty, "Card");
        Content = card;
        Loaded += (_, _) =>
        {
            var area = SystemParameters.WorkArea;
            Left = area.Left + (area.Width - ActualWidth) / 2;
            Top = area.Top + 70;
        };
    }

    public void Highlight(string id)
    {
        foreach (var (key, b) in _picks) b.FontWeight = key == id ? FontWeights.Bold : FontWeights.Normal;
    }
}
