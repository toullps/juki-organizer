using System.Windows;
using System.Windows.Controls;

namespace Lume.Desktop.Views;

public partial class TaskList : UserControl
{
    public TaskList() => InitializeComponent();

    private void OpenMenu(object sender, RoutedEventArgs e)
    {
        if (sender is FrameworkElement { Parent: Grid { ContextMenu: { } menu } row })
        {
            menu.DataContext = row.DataContext;
            menu.PlacementTarget = (UIElement)sender;
            menu.IsOpen = true;
        }
    }
}
