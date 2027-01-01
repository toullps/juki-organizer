using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Services;

namespace Lume.Desktop.Views;

public partial class FilesPane
{
    private FileSystemWatcher? _watcher;
    private DispatcherTimer? _refresh;
    private Point _press;
    private List<string> _dragging = [];

    private List<FileRow> SelectedRows => IsGrid ? [.. Tiles.SelectedItems.Cast<FileRow>()] : [.. Items.SelectedItems.Cast<FileRow>()];
    private List<string> SelectedPaths => [.. SelectedRows.Select(r => r.FullName)];
    private nint Handle => Window.GetWindow(this) is { } w ? new WindowInteropHelper(w).Handle : 0;

    private void InitializeOperations()
    {
        _refresh = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(500) };
        _refresh.Tick += (_, _) => { _refresh.Stop(); if (Here != null) Navigate(Here); };
        AllowDrop = true;
        DragOver += (_, e) =>
        {
            e.Effects = Here != null && e.Data.GetDataPresent(DataFormats.FileDrop)
                ? (Keyboard.Modifiers.HasFlag(ModifierKeys.Shift) ? DragDropEffects.Move : DragDropEffects.Copy) : DragDropEffects.None;
            e.Handled = true;
        };
        Drop += (_, e) =>
        {
            e.Handled = true;
            if (Here == null || e.Data.GetData(DataFormats.FileDrop) is not string[] files) return;
            var target = RowAt(e.OriginalSource) is { Folder: true } folder ? folder.FullName : Here;
            if (files.Contains(target)) return;
            Report(FileOps.Transfer(Handle, files, target, Keyboard.Modifiers.HasFlag(ModifierKeys.Shift)), "Nada foi copiado.");
        };
        PreviewMouseLeftButtonDown += (_, e) =>
        {
            _press = e.GetPosition(this);
            _dragging = RowAt(e.OriginalSource) is { } row && SelectedRows.Contains(row) ? SelectedPaths : [];
        };
        PreviewMouseMove += (_, e) =>
        {
            if (e.LeftButton != MouseButtonState.Pressed || _dragging.Count == 0) return;
            var move = e.GetPosition(this) - _press;
            if (Math.Abs(move.X) < 8 && Math.Abs(move.Y) < 8) return;
            var files = _dragging.ToArray();
            _dragging = [];
            DragDrop.DoDragDrop(this, new DataObject(DataFormats.FileDrop, files), DragDropEffects.Copy | DragDropEffects.Move);
        };
        PreviewMouseRightButtonUp += (_, e) =>
        {
            if (e.OriginalSource is not DependencyObject) return;
            var row = RowAt(e.OriginalSource);
            if (row != null && !SelectedRows.Contains(row)) { if (IsGrid) Tiles.SelectedItem = row; else Items.SelectedItem = row; }
            if (row == null) { Tiles.UnselectAll(); Items.UnselectAll(); }
            Menu().IsOpen = true;
            e.Handled = true;
        };
    }

    private static FileRow? RowAt(object source)
    {
        var element = source as DependencyObject;
        while (element != null)
        {
            if (element is FrameworkElement { DataContext: FileRow row }) return row;
            element = System.Windows.Media.VisualTreeHelper.GetParent(element);
        }
        return null;
    }

    private void Watch()
    {
        if (_watcher?.Path == Here) return;
        _watcher?.Dispose();
        _watcher = null;
        if (Here == null || Here.StartsWith(@"\\")) return;
        try
        {
            _watcher = new FileSystemWatcher(Here) { NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.Size };
            void Later(object? sender, FileSystemEventArgs e) => Dispatcher.BeginInvoke(() => { _refresh!.Stop(); _refresh.Start(); });
            _watcher.Created += Later;
            _watcher.Deleted += Later;
            _watcher.Changed += Later;
            _watcher.Renamed += (s, e) => Later(s, e);
            _watcher.EnableRaisingEvents = true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException) { _watcher = null; }
    }

    private void Report(bool ok, string failure)
    {
        if (Here != null) Navigate(Here);
        if (!ok) Status.Text = failure;
    }

    private void Safely(Action action)
    {
        try { action(); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException
            or System.Runtime.InteropServices.COMException or System.ComponentModel.Win32Exception) { Status.Text = "Não foi possível concluir. Tente de novo."; }
    }

    private void CopySelection(bool cut) => Safely(() =>
    {
        if (SelectedPaths.Count == 0) return;
        FileOps.ToClipboard(SelectedPaths, cut);
        Status.Text = cut ? "Pronto para mover. Cole na pasta de destino." : "Copiado.";
    });

    private void Paste() => Safely(() =>
    {
        var (paths, cut) = FileOps.FromClipboard();
        if (Here == null || paths.Count == 0) return;
        var ok = FileOps.Transfer(Handle, paths, Here, cut);
        if (ok && cut) Clipboard.Clear();
        Report(ok, "A colagem foi cancelada ou não terminou.");
    });

    private void Delete(bool permanent) => Safely(() =>
    {
        if (SelectedPaths.Count > 0) Report(FileOps.Remove(Handle, SelectedPaths, permanent), "A exclusão foi cancelada ou não terminou.");
    });

    private void Rename() => Safely(() =>
    {
        if (Selected is not { } row || Prompt.Ask("Renomear", row.Name) is not { Length: > 0 } name || name == row.Name) return;
        Report(FileOps.RenameTo(Handle, row.FullName, name.Trim()), "Não consegui renomear. Confira se o nome é válido.");
    });

    private void CreateFolder() => Safely(() =>
    {
        if (Here == null) return;
        var created = FileOps.NewFolder(Here);
        var name = Prompt.Ask("Nova pasta", Path.GetFileName(created));
        if (name is { Length: > 0 } && name != Path.GetFileName(created)) FileOps.RenameTo(Handle, created, name.Trim());
        Navigate(Here);
    });

    private void ShowProperties() => Safely(() => { if ((Selected?.FullName ?? Here) is { } path) FileOps.Properties(Handle, path); });

    /// <summary>Atalhos de teclado iguais aos do Explorador. Devolve true quando tratou a tecla.</summary>
    public bool Command(Key key, ModifierKeys modifiers)
    {
        var control = modifiers == ModifierKeys.Control;
        if (control && key == Key.C) CopySelection(false);
        else if (control && key == Key.X) CopySelection(true);
        else if (control && key == Key.V) Paste();
        else if (control && key == Key.A) { if (IsGrid) Tiles.SelectAll(); else Items.SelectAll(); }
        else if (key == Key.Delete && modifiers is ModifierKeys.None or ModifierKeys.Shift) Delete(modifiers == ModifierKeys.Shift);
        else if (key == Key.F2 && modifiers == ModifierKeys.None) Rename();
        else if (key == Key.N && modifiers == (ModifierKeys.Control | ModifierKeys.Shift)) CreateFolder();
        else if (key == Key.Enter && modifiers == ModifierKeys.Alt) ShowProperties();
        else return false;
        return true;
    }

    private ContextMenu Menu()
    {
        var menu = new ContextMenu();
        void Add(string text, Action run, bool enabled = true)
        {
            var item = new MenuItem { Header = text, IsEnabled = enabled };
            item.Click += (_, _) => run();
            menu.Items.Add(item);
        }
        var some = SelectedRows.Count > 0;
        var one = SelectedRows.Count == 1;
        var canPaste = false;
        try { canPaste = Clipboard.ContainsFileDropList(); } catch (System.Runtime.InteropServices.COMException) { }
        if (some)
        {
            Add("Abrir", OpenSelected, one);
            if (Selected is { Folder: false } file) Add("Abrir com…", () => Safely(() => FileOps.OpenWith(file.FullName)), one);
            menu.Items.Add(new Separator());
            Add("Recortar\tCtrl+X", () => CopySelection(true));
            Add("Copiar\tCtrl+C", () => CopySelection(false));
        }
        Add("Colar\tCtrl+V", Paste, canPaste);
        if (some)
        {
            Add("Renomear\tF2", Rename, one);
            Add("Excluir (Lixeira)\tDel", () => Delete(false));
            Add("Compactar em .zip", Zip);
            if (one && Selected?.Kind == "ZIP") Add("Extrair aqui", Unzip);
        }
        menu.Items.Add(new Separator());
        Add("Nova pasta\tCtrl+Shift+N", CreateFolder, Here != null);
        Add("Abrir no Explorador", OpenExplorer, Here != null);
        Add("Propriedades\tAlt+Enter", ShowProperties);
        return menu;
    }

    private async void Zip()
    {
        var paths = SelectedPaths;
        var folder = Here;
        if (folder == null || paths.Count == 0) return;
        var stem = Path.GetFileNameWithoutExtension(paths[0]);
        var target = Path.Combine(folder, stem + ".zip");
        for (var i = 2; File.Exists(target); i++) target = Path.Combine(folder, $"{stem} ({i}).zip");
        Status.Text = "Compactando…";
        try
        {
            await Task.Run(() =>
            {
                using var zip = System.IO.Compression.ZipFile.Open(target, System.IO.Compression.ZipArchiveMode.Create);
                foreach (var path in paths)
                {
                    var root = Path.GetDirectoryName(path)!;
                    var files = Directory.Exists(path)
                        ? Directory.EnumerateFiles(path, "*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint })
                        : [path];
                    foreach (var file in files)
                        System.IO.Compression.ZipFileExtensions.CreateEntryFromFile(zip, file, Path.GetRelativePath(root, file).Replace('\\', '/'));
                }
            });
            Report(true, "");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Report(false, "Não consegui compactar todos os itens."); }
    }

    private async void Unzip()
    {
        if (Selected is not { } row || Here == null) return;
        var stem = Path.GetFileNameWithoutExtension(row.Name);
        var target = Path.Combine(Here, stem);
        for (var i = 2; Directory.Exists(target) || File.Exists(target); i++) target = Path.Combine(Here, $"{stem} ({i})");
        Status.Text = "Extraindo…";
        try
        {
            await Task.Run(() => System.IO.Compression.ZipFile.ExtractToDirectory(row.FullName, target));
            Report(true, "");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException) { Report(false, "Não consegui extrair este arquivo."); }
    }
}
