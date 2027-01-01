using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;

namespace Lume.Desktop.Views;

public partial class FilesPane : UserControl
{
    public FilesNavigation Navigation { get; } = new(FolderReader.Read);
    public string? Here => Navigation.Current?.Path;
    public string Filter { get; private set; } = "";
    public bool IsGrid { get; private set; }
    public FileRow? Selected => Listing.SelectedItem as FileRow;
    public event Action<FilesPane>? Changed;
    public event Action<FilesPane>? Activated;
    private int _version;
    public static readonly DependencyProperty TileWidthProperty =
        DependencyProperty.Register(nameof(TileWidth), typeof(double), typeof(FilesPane), new PropertyMetadata(96d));
    public double TileWidth { get => (double)GetValue(TileWidthProperty); private set => SetValue(TileWidthProperty, value); }
    private System.Windows.Controls.Primitives.Selector Listing => IsGrid ? Tiles : Items;

    public FilesPane(bool grid)
    {
        IsGrid = grid;
        InitializeComponent();
        PreviewMouseDown += (_, _) => Activated?.Invoke(this);
        GotKeyboardFocus += (_, _) => Activated?.Invoke(this);
        Items.SelectionChanged += (_, _) => CountItems();
        Tiles.SelectionChanged += (_, _) => CountItems();
        Items.SizeChanged += (_, _) =>
        {
            DateColumn.Visibility = Items.ActualWidth >= 355 ? Visibility.Visible : Visibility.Collapsed;
            TypeColumn.Visibility = Items.ActualWidth >= 445 ? Visibility.Visible : Visibility.Collapsed;
            SizeColumn.Visibility = Items.ActualWidth >= 565 ? Visibility.Visible : Visibility.Collapsed;
        };
        Tiles.SizeChanged += (_, _) =>
        {
            TileWidth = FilesLayout.TileWidth(Tiles.ActualWidth, SystemParameters.VerticalScrollBarWidth);
        };
        Display();
        InitializeOperations();
    }

    public void SetActive(bool active)
    {
        ActiveMark.Visibility = active ? Visibility.Visible : Visibility.Hidden;
        Frame.SetResourceReference(Border.BorderBrushProperty, active ? "AccentBrush" : "OutlineBrush");
    }

    public void SortByName()
    {
        var sorts = Listing.Items.SortDescriptions;
        var direction = sorts.Count > 0 && sorts[0].PropertyName == nameof(FileRow.Name) &&
            sorts[0].Direction == ListSortDirection.Ascending ? ListSortDirection.Descending : ListSortDirection.Ascending;
        using (Listing.Items.DeferRefresh())
        {
            sorts.Clear();
            sorts.Add(new SortDescription(nameof(FileRow.Name), direction));
        }
        foreach (var column in Items.Columns) column.SortDirection = column.SortMemberPath == nameof(FileRow.Name) ? direction : null;
        if (Selected != null) ScrollToSelection();
    }

    private void ScrollToSelection()
    {
        if (IsGrid) Tiles.ScrollIntoView(Selected);
        else Items.ScrollIntoView(Selected);
    }

    public void Cancel()
    {
        _version++;
        Navigation.Cancel();
        _watcher?.Dispose();
        _watcher = null;
    }

    private static ScrollViewer? Scroller(DependencyObject element)
    {
        if (element is ScrollViewer viewer) return viewer;
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(element); i++)
            if (Scroller(VisualTreeHelper.GetChild(element, i)) is { } child) return child;
        return null;
    }


    public async void Navigate(string? path, int direction = 0)
    {
        var version = ++_version;
        var previousPath = Here;
        Remember();
        Status.Text = "Lendo pasta…";
        var ok = await Navigation.Navigate(path, direction);
        if (version != _version) return;
        if (!ok)
        {
            Status.Text = Navigation.Error ?? "Navegação cancelada.";
            if (Here == null) FolderName.Text = path ?? "Pasta indisponível";
            return;
        }
        if (direction != 0 || !StringComparer.OrdinalIgnoreCase.Equals(path, previousPath)) Filter = "";
        Display();
    }

    private void Remember() => Navigation.Remember(Selected?.FullName, Scroller(Listing)?.VerticalOffset ?? 0);

    public void Toggle()
    {
        Remember();
        IsGrid = !IsGrid;
        Display(changedView: true);
    }

    public void FocusList() => Listing.Focus();

    private void Display(bool changedView = false)
    {
        var visit = Navigation.Current;
        FolderName.Text = Here == null ? "Abrindo…" : Path.GetFileName(Here) is { Length: > 0 } label ? label : Here;
        FolderName.ToolTip = Here;
        ModeIcon.Text = IsGrid ? "\uE80A" : "\uEA37";
        Items.ItemsSource = Tiles.ItemsSource = null;
        Items.Visibility = IsGrid ? Visibility.Collapsed : Visibility.Visible;
        Tiles.Visibility = IsGrid ? Visibility.Visible : Visibility.Collapsed;
        Listing.ItemsSource = Navigation.Rows;
        ApplyFilter(Filter);
        foreach (var column in Items.Columns) column.SortDirection = null;
        Listing.SelectedItem = Navigation.Rows.FirstOrDefault(row =>
            StringComparer.OrdinalIgnoreCase.Equals(row.FullName, visit?.Selection));
        if (IsLoaded)
        {
            Listing.UpdateLayout();
            if (changedView && Selected != null) ScrollToSelection();
            else Scroller(Listing)?.ScrollToVerticalOffset(changedView ? 0 : visit?.Offset ?? 0);
        }
        Watch();
        Changed?.Invoke(this);
    }

    public void ApplyFilter(string query)
    {
        Filter = query;
        var text = query.Trim();
        Listing.Items.Filter = text.Length == 0 ? null : item =>
            item is FileRow row && row.Name.Contains(text, StringComparison.CurrentCultureIgnoreCase);
        CountItems();
    }

    private void CountItems()
    {
        Status.Text = Listing.Items.Count switch
        {
            0 => Filter.Trim().Length == 0 ? "Esta pasta está vazia." : "Nenhum nome encontrado nesta pasta.",
            1 => "1 item", var n => $"{n:N0} itens"
        };
        if (SelectedRows.Count > 1) Status.Text += $"   |   {SelectedRows.Count} selecionados";
        else if (Selected is { } row) Status.Text += "   |   1 selecionado" + (row.Folder ? "" : $"   |   {row.Size}");
    }

    public void OpenSelected()
    {
        if (Selected is { } item) Open(item);
    }

    private void TileClick(object sender, MouseButtonEventArgs e)
    {
        if (e.ChangedButton == MouseButton.Left && e.OriginalSource is DependencyObject hit &&
            ItemsControl.ContainerFromElement(Tiles, hit) is ListBoxItem { Content: FileRow row }) Open(row);
    }


    private void Launch(string path)
    {
        try
        {
            if (!DockService.Launch(new DockEntry { Target = path })) Status.Text = "Não foi possível abrir este item.";
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
        { Status.Text = "O item não está mais disponível."; }
    }
    public void OpenExplorer()
    {
        // chama o explorer.exe direto: com o Lume como padrão, abrir a pasta voltaria para cá
        if (Here != null) Safely(() => System.Diagnostics.Process.Start("explorer.exe", $"\"{Here}\"")?.Dispose());
    }
    private void Open(FileRow row) { if (row.Folder) Navigate(row.FullName); else Launch(row.FullName); }
    private void DoubleClick(object sender, MouseButtonEventArgs e)
    {
        if (e.ChangedButton == MouseButton.Left && e.OriginalSource is DependencyObject hit &&
            ItemsControl.ContainerFromElement(Items, hit) is DataGridRow { Item: FileRow row }) Open(row);
    }


    // Carrega apenas itens visíveis da grade, fora da thread da interface.
    private static readonly SemaphoreSlim Slots = new(3);
    private readonly HashSet<Image> _images = [];
    private readonly Dictionary<Image, CancellationTokenSource> _requests = new();

    private void LoadPreview(object sender, RoutedEventArgs e)
    {
        var image = (Image)sender;
        if (image.DataContext is not FileRow { Folder: false } row ||
            row.Kind is not ("PNG" or "JPG" or "JPEG" or "WEBP" or "GIF" or "BMP" or "MP4" or "MOV" or "HEIC")) return;
        _images.Add(image);
        UpdatePreview(image);
    }

    private void ReleasePreview(object sender, RoutedEventArgs e)
    {
        var image = (Image)sender;
        _images.Remove(image);
        Clear(image);
    }

    private void Clear(Image image)
    {
        if (_requests.Remove(image, out var job)) job.Cancel();
        image.Source = null;
    }

    private void OnScroll(object sender, ScrollChangedEventArgs e)
    {
        foreach (var image in _images) UpdatePreview(image);
    }

    private async void UpdatePreview(Image image)
    {
        if (!image.IsLoaded || !image.IsVisible || image.DataContext is not FileRow row) return;
        var y = image.TranslatePoint(new Point(), Tiles).Y;
        if (y < -150 || y > Tiles.ActualHeight + 70) { Clear(image); return; }
        if (image.Source != null || _requests.ContainsKey(image)) return;
        using var job = new CancellationTokenSource();
        _requests[image] = job;
        try
        {
            await Slots.WaitAsync(job.Token);
            try
            {
                var bitmap = await Task.Run(() =>
                {
                    if (row.FullName.StartsWith(@"\\") || new DriveInfo(Path.GetPathRoot(row.FullName)!).DriveType == DriveType.Network ||
                        (File.GetAttributes(row.FullName) & (FileAttributes.Offline | FileAttributes.ReparsePoint)) != 0)
                        return null;
                    return Native.ShellImage(row.FullName, 160);
                }, job.Token);
                if (!job.IsCancellationRequested && ReferenceEquals(image.DataContext, row)) image.Source = bitmap;
            }
            finally { Slots.Release(); }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException
            or OperationCanceledException or System.Runtime.InteropServices.COMException or NotSupportedException) { }
        finally { if (_requests.GetValueOrDefault(image) == job) _requests.Remove(image); }
    }
}


