using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Lume.Core;
using Lume.Desktop.Services;
using Lume.Desktop.Widgets;

namespace Lume.Desktop.Views;

/// <summary>Janela central: início, foco, gato, galeria de widgets e visuais.</summary>
internal sealed class HubWindow : Window
{
    private readonly Shell _shell;
    private readonly ContentControl _body = new();
    private readonly StackPanel _nav = new() { Orientation = Orientation.Horizontal };
    private readonly DispatcherTimer _clock = new() { Interval = TimeSpan.FromSeconds(1) };
    private DotText? _big, _timer;
    private string _page = "inicio";

    private static readonly (string Id, string Name, string Glyph)[] Pages =
    [
        ("inicio", "Início", "\uE80F"), ("foco", "Foco", "\uE916"), ("gato", "Gato", "\uEB52"), ("widgets", "Widgets", "\uE71D"), ("visuais", "Visuais", "\uE790"),
    ];

    public HubWindow(Shell shell)
    {
        _shell = shell;
        Title = Branding.AppName + " — Central";
        var area = SystemParameters.WorkArea;
        Width = Math.Min(900, area.Width - 40);
        Height = Math.Min(660, area.Height - 40);
        MinWidth = 620;
        MinHeight = 440;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        SetResourceReference(BackgroundProperty, "SurfaceBrush");
        SetResourceReference(FontFamilyProperty, "UiFont");
        SetResourceReference(TextElement.ForegroundProperty, "TextBrush");

        var bar = new Border { Child = _nav, HorizontalAlignment = HorizontalAlignment.Center, CornerRadius = new CornerRadius(22), Padding = new Thickness(6), Margin = new Thickness(0, 8, 0, 14) };
        bar.SetResourceReference(Border.BackgroundProperty, "FieldBrush");
        var root = new DockPanel();
        DockPanel.SetDock(bar, Dock.Bottom);
        root.Children.Add(bar);
        root.Children.Add(new ScrollViewer { Content = _body, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(26, 22, 26, 6) });
        Content = root;

        foreach (var (id, name, glyph) in Pages)
        {
            var icon = Text(glyph, 15);
            icon.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
            var row = new StackPanel { Orientation = Orientation.Horizontal };
            row.Children.Add(icon);
            var label = Text(name, 13);
            label.Margin = new Thickness(8, 0, 0, 0);
            row.Children.Add(label);
            var button = new Button { Content = row, Tag = id, Padding = new Thickness(14, 7, 14, 7) };
            System.Windows.Automation.AutomationProperties.SetName(button, name);
            button.Click += (_, _) => Go(id);
            _nav.Children.Add(button);
        }

        _clock.Tick += (_, _) => Second();
        _clock.Start();
        _shell.SettingsChanged += Draw;
        _shell.DeskChanged += OnDesk;
        Closed += (_, _) => { _clock.Stop(); _shell.SettingsChanged -= Draw; _shell.DeskChanged -= OnDesk; };
        PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) Close(); };
    }

    private void OnDesk() { if (_page == "gato") Draw(); }

    public void Go(string page)
    {
        _page = Pages.Any(p => p.Id == page) ? page : "inicio";
        Draw();
        Interop.Motion.Appear(_body, 8);
    }

    private void Second()
    {
        if (_big != null) _big.Text = DateTime.Now.ToString(_shell.Settings.Use24Hours ? "HH:mm" : "hh:mm");
        if (_timer != null) _timer.Text = _shell.Focus.Active ? _shell.Focus.Remaining.ToString(@"mm\:ss") : "25:00";
    }

    private static TextBlock Text(string text, double size, bool soft = false, bool bold = false)
    {
        var block = new TextBlock { Text = text, FontSize = size, TextWrapping = TextWrapping.Wrap, VerticalAlignment = VerticalAlignment.Center, FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal };
        if (soft) block.SetResourceReference(TextBlock.ForegroundProperty, "Text2Brush");
        return block;
    }

    private static Border Card(UIElement child, double width = double.NaN)
    {
        var card = new Border { Child = child, CornerRadius = new CornerRadius(22), Padding = new Thickness(18), Margin = new Thickness(0, 0, 12, 12), Width = width, BorderThickness = new Thickness(1) };
        card.SetResourceReference(Border.BackgroundProperty, "GlassBrush");
        card.SetResourceReference(Border.BorderBrushProperty, "RimBrush");
        return card;
    }

    private static Button Chip(string text, Action run, bool main = false)
    {
        var button = new Button { Content = text, Margin = new Thickness(0, 0, 8, 8), Padding = new Thickness(14, 7, 14, 7) };
        if (main) button.SetResourceReference(StyleProperty, "Primary");
        else button.SetResourceReference(BackgroundProperty, "HoverBrush");
        button.Click += (_, _) => run();
        return button;
    }

    private static StackPanel Stack(params UIElement[] items)
    {
        var stack = new StackPanel();
        foreach (var item in items) stack.Children.Add(item);
        return stack;
    }

    private static WrapPanel Wrap(params UIElement[] items)
    {
        var wrap = new WrapPanel();
        foreach (var item in items) wrap.Children.Add(item);
        return wrap;
    }

    private static TextBlock Title2(string text)
    {
        var title = Text(text, 22, false, true);
        title.Margin = new Thickness(0, 0, 0, 14);
        return title;
    }

    private void Draw()
    {
        _big = _timer = null;
        foreach (Button button in _nav.Children)
        {
            if ((string)button.Tag == _page) button.SetResourceReference(BackgroundProperty, "HoverBrush");
            else button.Background = Brushes.Transparent;
        }
        _body.Content = _page switch { "foco" => FocusPage(), "gato" => Cat(), "widgets" => Gallery(), "visuais" => Looks2(), _ => Home() };
        Second();
    }

    private UIElement Home()
    {
        _big = new DotText(13) { HorizontalAlignment = HorizontalAlignment.Center };
        var now = DateTime.Now.ToString("dddd, d 'de' MMMM", Dates.PtBr);
        var date = Text(now, 15, true);
        date.HorizontalAlignment = HorizontalAlignment.Center;
        date.Margin = new Thickness(0, 14, 0, 24);
        var scene = Scenes.Next(_shell.Settings.Scene);
        return Stack(_big, date, Wrap(
            Card(Stack(Text("Hoje", 15, false, true), Text("Suas tarefas do Juki e do Lume.", 12.5, true), Chip("Ver tarefas", () => _shell.OpenPanel("tarefas"))), 240),
            Card(Stack(Text("Foco", 15, false, true), Text("Um tempo sem distrações.", 12.5, true), Chip("Começar", () => Go("foco"))), 240),
            Card(Stack(Text("Experimente", 15, false, true), Text($"Visual “{scene.Name}”: papel de parede, cores e efeito.", 12.5, true), Chip("Aplicar", () => _shell.ApplyScene(scene), true)), 240)));
    }

    private UIElement FocusPage()
    {
        _timer = new DotText(15) { HorizontalAlignment = HorizontalAlignment.Center, Margin = new Thickness(0, 24, 0, 28) };
        var lengths = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Center };
        foreach (var minutes in new[] { 15, 25, 45, 60 })
            lengths.Children.Add(Chip($"{minutes} min", () => { _shell.StartFocus(TimeSpan.FromMinutes(minutes)); Draw(); }, minutes == 25));
        var controls = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Center };
        if (_shell.Focus.Active)
        {
            controls.Children.Add(Chip(_shell.Focus.Paused ? "Retomar" : "Pausar", () => { if (_shell.Focus.Paused) _shell.Focus.Resume(); else _shell.Focus.Pause(); _shell.FocusChanged(); Draw(); }));
            controls.Children.Add(Chip("Encerrar", () => { _shell.Focus.Stop(); _shell.FocusChanged(); Draw(); }));
        }
        return Stack(_timer, lengths, controls);
    }

    private UIElement Choices(string title, string current, Action<string> choose, params (string Id, string Name)[] options)
    {
        var wrap = new WrapPanel();
        foreach (var (id, name) in options) wrap.Children.Add(Chip(name, () => { choose(id); _shell.Apply(); Draw(); }, id == current));
        var label = Text(title, 13, true);
        label.Margin = new Thickness(0, 10, 0, 6);
        return Stack(label, wrap);
    }

    private UIElement Cat()
    {
        var s = _shell.Settings;
        var cat = new CatCard(_shell) { IsHitTestVisible = false, HorizontalAlignment = HorizontalAlignment.Center };
        var shown = s.Widget(AppSettings.Cat).Visible;
        return Stack(Title2("Gatinho"),
            Card(Stack(cat, Text($"{_shell.Desk.CatMeals} petiscos até agora", 12.5, true))),
            Wrap(Chip("Dar petisco", _shell.FeedCat, true), Chip(shown ? "Guardar" : "Chamar para a área de trabalho", () => { _shell.SetVisible(AppSettings.Cat, !shown); Draw(); })),
            Choices("Cor", s.CatColor, v => s.CatColor = v, ("preto", "Preto"), ("laranja", "Laranja"), ("branco", "Branco")),
            Choices("Jeito", s.CatMode, v => s.CatMode = v, ("olha", "Olha o mouse"), ("passeia", "Segue o mouse"), ("soneca", "Soneca")),
            Choices("Tamanho", s.CatSize.ToString(), v => s.CatSize = int.Parse(v), ("0", "P"), ("1", "M"), ("2", "G")));
    }

    private UIElement Gallery()
    {
        var wrap = new WrapPanel();
        foreach (var (id, name, about) in DeskCard.Catalog)
        {
            var visible = _shell.Settings.Widget(id).Visible;
            var preview = DeskCard.Create(id, _shell);
            preview.IsHitTestVisible = false;
            preview.Focusable = false;
            var box = new Viewbox { Child = preview, Height = 130, Stretch = Stretch.Uniform, StretchDirection = StretchDirection.DownOnly, Margin = new Thickness(0, 0, 0, 10) };
            var toggle = Chip(visible ? "✓ Na área de trabalho" : "+ Colocar", () => { _shell.SetVisible(id, !visible); Draw(); }, !visible);
            toggle.Margin = new Thickness(0, 8, 0, 0);
            System.Windows.Automation.AutomationProperties.SetName(toggle, $"{(visible ? "Tirar" : "Colocar")} {name}");
            wrap.Children.Add(Card(Stack(box, Text(name, 14, false, true), Text(about, 12, true), toggle), 250));
        }
        return Stack(Title2("Widgets"), Wrap(Chip("Alinhar", _shell.LineUp), Chip("Mover na tela", () => { WindowState = WindowState.Minimized; _shell.BeginEdit(); })), wrap);
    }

    private UIElement Looks2()
    {
        var s = _shell.Settings;
        var scenes = new WrapPanel();
        foreach (var scene in Scenes.All)
        {
            var picture = new DrawingImage(Wallpaper.Draw(scene, 320, 180).Drawing);
            var image = new Border { Width = 224, Height = 126, CornerRadius = new CornerRadius(14), Background = new ImageBrush(picture) };
            var name = Text(scene.Name + (s.Scene == scene.Id ? "  ✓" : ""), 13.5, false, true);
            name.Margin = new Thickness(4, 8, 0, 2);
            var button = new Button { Content = Stack(image, name), Padding = new Thickness(6), Margin = new Thickness(0, 0, 8, 8), ToolTip = "Troca papel de parede, cores e efeito" };
            System.Windows.Automation.AutomationProperties.SetName(button, "Aplicar visual " + scene.Name);
            button.Click += (_, _) => { _shell.ApplyScene(scene); Draw(); };
            scenes.Children.Add(button);
        }
        var restore = Chip("Voltar ao meu papel de parede", () => { _shell.RestoreWallpaper(); Draw(); });
        restore.HorizontalAlignment = HorizontalAlignment.Left;
        restore.IsEnabled = s.PreviousWallpaper != null;
        return Stack(Title2("Um clique, tudo novo"), scenes, restore,
            Choices("Efeito (só anima com a área de trabalho em foco)", s.Effect, v => s.Effect = v, [.. Scenes.Effects]),
            Choices("Cores", s.Look, v => s.Look = v, [.. Lume.Core.Looks.All.Select(l => (l.Id, l.Name))]),
            Choices("Material", s.Solid ? "solido" : s.Acrylic ? "cristal" : "vidro", v => (s.Solid, s.Acrylic) = (v == "solido", v == "cristal"), ("vidro", "Vidro"), ("cristal", "Cristal fosco"), ("solido", "Sólido")),
            Choices("Tamanho da dock", s.DockSize.ToString(), v => s.DockSize = int.Parse(v), ("0", "P"), ("1", "M"), ("2", "G")));
    }
}
