using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Lume.Core;
using Lume.Desktop.Interop;

namespace Lume.Desktop.Widgets;

/// <summary>Volume por programa, área de transferência e prateleira de arquivos da ilha.</summary>
public partial class TopBar
{
    private long _dragging;
    private Point _shelfPress;

    private void AttachExtras()
    {
        _shell.Clipboard.Changed += () => { if (_tab == 6) ShowClipboard(); };
        AllowDrop = true;
        DragOver += (_, e) =>
        {
            e.Handled = true;
            var files = e.Data.GetDataPresent(DataFormats.FileDrop) && !e.Data.GetDataPresent("lume.prateleira");
            e.Effects = files ? DragDropEffects.Copy : DragDropEffects.None;
            if (!files) return;
            _dragging = Environment.TickCount64;
            _close.Stop();
            if (!Expanded) Expand();
            ShowTab(7);
        };
        DragLeave += (_, _) => _close.Start();
        Drop += (_, e) =>
        {
            e.Handled = true;
            if (e.Data.GetData(DataFormats.FileDrop) is not string[] files) return;
            foreach (var file in files)
                if (!_shell.Settings.Shelf.Contains(file, StringComparer.OrdinalIgnoreCase)) _shell.Settings.Shelf.Add(file);
            if (_shell.Settings.Shelf.Count > 24) _shell.Settings.Shelf.RemoveRange(0, _shell.Settings.Shelf.Count - 24);
            _shell.Save();
            ShowShelf();
            _close.Start();
        };
    }

    private void Fill(int tab)
    {
        if (tab == 5) ShowMixer();
        else if (tab == 6) ShowClipboard();
        else if (tab == 7) ShowShelf();
    }

    private static TextBlock Muted(string text)
    {
        var block = new TextBlock { Text = text, TextWrapping = TextWrapping.Wrap, FontSize = 12.5, Margin = new Thickness(4, 2, 4, 8) };
        block.SetResourceReference(TextBlock.ForegroundProperty, "Text2Brush");
        return block;
    }

    // ---------- volume por programa ----------
    private void ShowMixer()
    {
        MixerList.Children.Clear();
        if (OutputVolume.Read() is { } master)
            MixerList.Children.Add(MixerRow("Tudo", "\uE767", null, master.Percent, v => OutputVolume.Set(v)));
        var apps = _shell.Capturing ? [new AppVolumes.App("Música (exemplo)", null, 70), new AppVolumes.App("Navegador (exemplo)", null, 45)] : AppVolumes.Read();
        foreach (var app in apps)
            MixerList.Children.Add(MixerRow(app.Name, "\uE7F5", app.Path, app.Percent, v => AppVolumes.Set(app.Name, v)));
        if (apps.Count == 0) MixerList.Children.Add(Muted("Os programas aparecem aqui quando estão tocando som."));
    }

    private static FrameworkElement MixerRow(string name, string glyph, string? path, double percent, Action<double> set)
    {
        var row = new DockPanel { Margin = new Thickness(4, 4, 4, 4) };
        var picture = path == null ? null : Native.ShellImage(path, 32);
        FrameworkElement icon;
        if (picture != null) icon = new Image { Source = picture, Width = 20, Height = 20 };
        else
        {
            var text = new TextBlock { Text = glyph, FontSize = 16, Width = 20, TextAlignment = TextAlignment.Center };
            text.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
            text.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush");
            icon = text;
        }
        icon.Margin = new Thickness(0, 0, 10, 0);
        icon.VerticalAlignment = VerticalAlignment.Center;
        var number = new TextBlock { Text = $"{percent:0}", Width = 30, TextAlignment = TextAlignment.Right, VerticalAlignment = VerticalAlignment.Center, FontSize = 12 };
        DockPanel.SetDock(number, Dock.Right);
        var slider = new Slider { Maximum = 100, Value = percent, VerticalAlignment = VerticalAlignment.Center, IsMoveToPointEnabled = true };
        System.Windows.Automation.AutomationProperties.SetName(slider, "Volume de " + name);
        slider.ValueChanged += (_, e) => { number.Text = $"{e.NewValue:0}"; set(e.NewValue); };
        var label = new TextBlock { Text = name, Width = 104, TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center, FontSize = 13, ToolTip = name };
        row.Children.Add(icon);
        row.Children.Add(label);
        row.Children.Add(number);
        row.Children.Add(slider);
        return row;
    }

    // ---------- área de transferência ----------
    private void ShowClipboard()
    {
        ClipList.Children.Clear();
        var on = _shell.Settings.ClipboardHistory || _shell.Capturing;
        ClipToggle.Content = on ? "Desligar histórico" : "Ligar histórico";
        ClipClear.Visibility = on && _shell.Clipboard.Items.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        if (!on)
        {
            ClipList.Children.Add(Muted("Desligado. Ligando, o Lume lembra os últimos 20 textos que você copiar, só na memória: some ao fechar. Senhas marcadas pelo gerenciador de senhas ficam de fora."));
            return;
        }
        var items = _shell.Capturing ? ["https://exemplo.com/pedido (exemplo)", "Rua das Flores, 100 (exemplo)"] : _shell.Clipboard.Items;
        if (items.Count == 0) ClipList.Children.Add(Muted("Copie um texto e ele aparece aqui. Clique para copiar de novo."));
        foreach (var item in items)
        {
            var line = string.Join(' ', item.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
            var button = new Button { Content = new TextBlock { Text = line, TextTrimming = TextTrimming.CharacterEllipsis, FontSize = 12.5 }, HorizontalContentAlignment = HorizontalAlignment.Left, Margin = new Thickness(0, 1, 0, 1) };
            button.Click += (_, _) =>
            {
                try { System.Windows.Clipboard.SetText(item); }
                catch (System.Runtime.InteropServices.COMException) { }
            };
            ClipList.Children.Add(button);
        }
    }

    private void ToggleClipboard(object sender, RoutedEventArgs e)
    {
        _shell.Settings.ClipboardHistory = !_shell.Settings.ClipboardHistory;
        _shell.Clipboard.Enable(_shell.Settings.ClipboardHistory);
        _shell.Save();
        ShowClipboard();
    }

    private void ClearClipboard(object sender, RoutedEventArgs e) { _shell.Clipboard.Clear(); ShowClipboard(); }

    // ---------- prateleira ----------
    private void ShowShelf()
    {
        ShelfList.Children.Clear();
        var shelf = _shell.Settings.Shelf;
        shelf.RemoveAll(p => !File.Exists(p) && !Directory.Exists(p));
        ShelfClear.Visibility = shelf.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        ShelfHint.Visibility = shelf.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        foreach (var path in shelf)
        {
            var name = Path.GetFileName(path);
            var stack = new StackPanel { Width = 72 };
            stack.Children.Add(new Image { Source = Native.ShellImage(path, 96), Width = 46, Height = 46, Margin = new Thickness(0, 0, 0, 4) });
            stack.Children.Add(new TextBlock { Text = name, FontSize = 11, TextTrimming = TextTrimming.CharacterEllipsis, TextAlignment = TextAlignment.Center });
            var tile = new Button { Content = stack, ToolTip = name, Padding = new Thickness(3, 6, 3, 4) };
            tile.Click += (_, _) => Services.DockService.Launch(new DockEntry { Target = path });
            tile.PreviewMouseLeftButtonDown += (_, e) => _shelfPress = e.GetPosition(this);
            tile.PreviewMouseMove += (_, e) =>
            {
                var move = e.GetPosition(this) - _shelfPress;
                if (e.LeftButton != MouseButtonState.Pressed || (Math.Abs(move.X) < 8 && Math.Abs(move.Y) < 8)) return;
                var data = new DataObject(DataFormats.FileDrop, new[] { path });
                data.SetData("lume.prateleira", true);
                DragDrop.DoDragDrop(tile, data, DragDropEffects.Copy);
            };
            var remove = new Button { Content = "×", Width = 20, Height = 20, Padding = new Thickness(0), FontSize = 13, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top };
            remove.SetResourceReference(BackgroundProperty, "HoverBrush");
            System.Windows.Automation.AutomationProperties.SetName(remove, "Tirar " + name);
            remove.Click += (_, _) => { shelf.Remove(path); _shell.Save(); ShowShelf(); };
            var cell = new Grid { Margin = new Thickness(2) };
            cell.Children.Add(tile);
            cell.Children.Add(remove);
            ShelfList.Children.Add(cell);
        }
    }

    private void ClearShelf(object sender, RoutedEventArgs e) { _shell.Settings.Shelf.Clear(); _shell.Save(); ShowShelf(); }

    // ---------- ações rápidas ----------
    private void Snip(object sender, RoutedEventArgs e)
    {
        Collapse();
        Process.Start(new ProcessStartInfo("ms-screenclip:") { UseShellExecute = true })?.Dispose();
    }
    private void NextLook(object sender, RoutedEventArgs e) => _shell.NextScene();
    private void FeedCat(object sender, RoutedEventArgs e) { Collapse(); _shell.FeedCat(); }
    private void OpenHub(object sender, RoutedEventArgs e) { Collapse(); _shell.OpenHub(); }
}
