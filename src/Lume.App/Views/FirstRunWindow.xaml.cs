using System.Windows;
using Lume.Core;
using Lume.Desktop.Services;

namespace Lume.Desktop.Views;

public partial class FirstRunWindow : Window
{
    private readonly Shell _shell;

    public FirstRunWindow(Shell shell)
    {
        InitializeComponent();
        _shell = shell;
        Title = Branding.FullName;
    }

    private void SideChanged(object sender, RoutedEventArgs e)
    {
        if (Preview is not null && RightSide is not null)
            Preview.HorizontalAlignment = RightSide.IsChecked == true ? HorizontalAlignment.Right : HorizontalAlignment.Left;
    }

    private void Confirm(object sender, RoutedEventArgs e)
    {
        _shell.Settings.ChooseSide(RightSide.IsChecked == true);
        _shell.Settings.FirstRunDone = true;
        _shell.Save();
        DialogResult = true;
    }
}
