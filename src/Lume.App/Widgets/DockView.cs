using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Interop;
using Lume.Desktop.Services;

namespace Lume.Desktop.Widgets;

/// <summary>Dock: ícones que crescem sob o mouse, nome acima, ponto de "aberto" e relógio na ponta.</summary>
public sealed class DockView : Border
{
    private readonly Shell _shell;
    private readonly StackPanel _row = new() { Orientation = Orientation.Horizontal, Height = 66 };
    private readonly TextBlock _clock = new() { VerticalAlignment = VerticalAlignment.Center, FontSize = 14, Margin = new Thickness(12, 0, 4, 0) };
    private readonly List<(DockEntry Entry, Button Button, Ellipse Dot)> _items = [];
    private readonly DispatcherTimer _running = new() { Interval = TimeSpan.FromSeconds(4) };

    public DockView(Shell shell)
    {
        _shell = shell;
        SetResourceReference(StyleProperty, "Card");
        Padding = new Thickness(10, 0, 10, 0);
        CornerRadius = new CornerRadius(22);
        Child = _row;
        _clock.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
        AllowDrop = true;
        Drop += OnDrop;
        KeyboardNavigation.SetDirectionalNavigation(_row, KeyboardNavigationMode.Cycle);
        _running.Tick += (_, _) => UpdateRunning();
        IsVisibleChanged += (_, _) => { if (IsVisible) _running.Start(); else _running.Stop(); };
        Rebuild();
    }

    public void SetClock(DateTime now) => _clock.Text = now.ToString(_shell.Settings.Use24Hours ? "HH:mm" : "h:mm", Dates.PtBr);

    public void Rebuild()
    {
        _row.Children.Clear();
        _items.Clear();
        _row.Children.Add(MakeButton("Abrir o " + Branding.AppName, Glyph("\uE71D"), () => _shell.OpenPanel()));
        var entries = _shell.Settings.DockItems;
        var max = Math.Max(4, (int)((SystemParameters.WorkArea.Width - 220) / 56));
        foreach (var entry in entries.Take(max)) _row.Children.Add(MakeItem(entry));
        if (entries.Count > max)
        {
            var rest = entries.Skip(max).ToList();
            Button? more = null;
            more = MakeButton("Mais itens", Glyph("\uE712"), () => ShowMenu(more!, rest.Select(x => (x.Name, (Action)(() => Open(x, more!))))));
            _row.Children.Add(more);
        }
        _row.Children.Add(_clock);
        SetClock(DateTime.Now);
        UpdateRunning();
    }

    private static TextBlock Glyph(string g, double size = 22)
    {
        var t = new TextBlock { Text = g, FontSize = size, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        t.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
        t.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
        return t;
    }

    private Button MakeButton(string name, UIElement icon, Action click)
    {
        var scale = new ScaleTransform(1, 1);
        var button = new Button
        {
            Width = 48, Height = 56, Padding = new Thickness(0), Margin = new Thickness(4, 0, 4, 0), Content = icon,
            RenderTransform = scale, RenderTransformOrigin = new Point(0.5, 0.85),
            ToolTip = new ToolTip { Content = name, Placement = PlacementMode.Top },
        };
        ToolTipService.SetInitialShowDelay(button, 150);
        AutomationProperties.SetName(button, name);
        void Grow(double to)
        {
            if (!_shell.Settings.DockMagnify) to = 1;
            var duration = SystemParameters.ClientAreaAnimation ? TimeSpan.FromMilliseconds(130) : TimeSpan.Zero;
            var a = new DoubleAnimation(to, duration);
            scale.BeginAnimation(ScaleTransform.ScaleXProperty, a);
            scale.BeginAnimation(ScaleTransform.ScaleYProperty, a);
        }
        button.MouseEnter += (_, _) => Grow(1.3);
        button.MouseLeave += (_, _) => Grow(1);
        button.GotKeyboardFocus += (_, _) => Grow(1.3);
        button.LostKeyboardFocus += (_, _) => Grow(1);
        button.Click += (_, _) => click();
        return button;
    }

    private Button MakeItem(DockEntry entry)
    {
        var exists = DockService.Exists(entry);
        UIElement icon = exists && DockService.Icon(entry) is { } img
            ? new Image { Source = img, Width = 40, Height = 40 }
            : Glyph(!exists ? "\uE783" : DockService.IsLink(entry.Target) ? "\uE774" : "\uE7C3", 28);
        var dot = new Ellipse { Width = 5, Height = 5, Margin = new Thickness(0, 3, 0, 0), Visibility = Visibility.Hidden };
        dot.SetResourceReference(Shape.FillProperty, "AccentBrush");
        var stack = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        stack.Children.Add(icon);
        stack.Children.Add(dot);
        Button? button = null;
        button = MakeButton(exists ? entry.Name : entry.Name + " (não encontrado)", stack, () => Open(entry, button!));
        var menu = new ContextMenu();
        void Item(string header, Action run) { var m = new MenuItem { Header = header }; m.Click += (_, _) => run(); menu.Items.Add(m); }
        Item("Abrir nova janela", () => Launch(entry, button));
        Item("Mover para a esquerda", () => _shell.MoveDock(entry, -1));
        Item("Mover para a direita", () => _shell.MoveDock(entry, 1));
        Item("Renomear…", () => _shell.RenameDock(entry));
        if (!exists) Item("Localizar novamente…", () => _shell.RelocateDock(entry));
        Item(exists ? "Desafixar" : "Remover atalho", () => _shell.RemoveDock(entry));
        button.ContextMenu = menu;
        _items.Add((entry, button, dot));
        return button;
    }

    private static void ShowMenu(FrameworkElement anchor, IEnumerable<(string, Action)> items)
    {
        var menu = new ContextMenu { PlacementTarget = anchor, Placement = PlacementMode.Top };
        foreach (var (title, run) in items)
        {
            var m = new MenuItem { Header = title.Length > 60 ? title[..60] + "…" : title };
            m.Click += (_, _) => run();
            menu.Items.Add(m);
        }
        menu.IsOpen = true;
    }

    private void Open(DockEntry entry, FrameworkElement anchor)
    {
        if (!DockService.Exists(entry))
        {
            ShowMenu(anchor, [("Localizar novamente…", () => _shell.RelocateDock(entry)), ("Remover atalho", () => _shell.RemoveDock(entry))]);
            return;
        }
        var windows = DockService.Windows(entry);
        if (windows.Count == 0) Launch(entry, anchor);
        else if (windows.Count == 1) Native.Activate(windows[0].Hwnd);
        else ShowMenu(anchor, windows.Select(w => (w.Title, (Action)(() => Native.Activate(w.Hwnd))))
            .Append(("Abrir nova janela", () => Launch(entry, anchor))));
    }

    private void Launch(DockEntry entry, FrameworkElement anchor)
    {
        if (!DockService.Launch(entry)) ShowMenu(anchor, [("Não consegui abrir. Localizar novamente…", () => _shell.RelocateDock(entry))]);
    }

    private void UpdateRunning()
    {
        foreach (var (entry, _, dot) in _items)
            dot.Visibility = DockService.Windows(entry).Count > 0 ? Visibility.Visible : Visibility.Hidden;
    }

    private void OnDrop(object sender, DragEventArgs e)
    {
        if (e.Data.GetData(DataFormats.FileDrop) is string[] files)
            foreach (var f in files) _shell.AddDock(f);
    }
}
