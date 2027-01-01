using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Lume.Core;
using Lume.Desktop.Services;
using Microsoft.Win32;

namespace Lume.Desktop.Widgets;

/// <summary>Cartão solto na área de trabalho. O próprio cartão é a superfície de vidro.</summary>
public abstract class DeskCard : Border
{
    protected readonly Shell Shell;

    protected DeskCard(Shell shell)
    {
        Shell = shell;
        SetResourceReference(StyleProperty, "Card");
        CornerRadius = new CornerRadius(26);
        SetResourceReference(TextElement.ForegroundProperty, "TextBrush");
        Loaded += (_, _) => { Shell.DeskChanged += Refresh; Refresh(); };
        Unloaded += (_, _) => Shell.DeskChanged -= Refresh;
    }

    public abstract void Refresh();

    protected static TextBlock Label(string text, double size = 12.5, bool soft = false, FontWeight? weight = null)
    {
        var block = new TextBlock { Text = text, FontSize = size, TextWrapping = TextWrapping.Wrap, FontWeight = weight ?? FontWeights.Normal };
        block.SetResourceReference(TextBlock.ForegroundProperty, soft ? "Text2Brush" : "TextBrush");
        return block;
    }

    protected static Button Small(string text, string name, Action run)
    {
        var button = new Button { Content = text, Padding = new Thickness(9, 3, 9, 3), FontSize = 12 };
        System.Windows.Automation.AutomationProperties.SetName(button, name);
        button.Click += (_, _) => run();
        return button;
    }

    protected static DateOnly Today => DateOnly.FromDateTime(DateTime.Now);

    /// <summary>Constrói o widget pelo id; usado no desktop e na galeria.</summary>
    public static DeskCard Create(string id, Shell shell) => id switch
    {
        AppSettings.Dots => new DotsClock(shell),
        AppSettings.Habits => new HabitsCard(shell),
        AppSettings.Water => new WaterCard(shell),
        AppSettings.MoonCard => new MoonWidget(shell),
        AppSettings.Countdown => new CountdownCard(shell),
        AppSettings.Photos => new PhotosCard(shell),
        AppSettings.NoteCard => new NoteWidget(shell),
        _ => new CatCard(shell),
    };

    public static readonly (string Id, string Name, string About)[] Catalog =
    [
        (AppSettings.Dots, "Relógio de pontos", "Hora grande em pontinhos"),
        (AppSettings.Habits, "Hábitos da semana", "Um coração por dia cumprido"),
        (AppSettings.Water, "Água", "Copos de hoje"),
        (AppSettings.MoonCard, "Lua", "Fase de hoje"),
        (AppSettings.Countdown, "Contagem", "Dias até uma data"),
        (AppSettings.Photos, "Fotos", "Suas fotos em estilo polaroid"),
        (AppSettings.NoteCard, "Nota", "Um lembrete rápido"),
        (AppSettings.Cat, "Gatinho", "Companhia acima da dock"),
    ];
}

public sealed class DotsClock : DeskCard
{
    private readonly DotText _time = new(9);
    private readonly TextBlock _date = Label("", 14, true);

    public DotsClock(Shell shell) : base(shell)
    {
        var stack = new StackPanel();
        stack.Children.Add(_time);
        _date.Margin = new Thickness(0, 12, 0, 0);
        stack.Children.Add(_date);
        Child = stack;
    }

    public override void Refresh()
    {
        var now = DateTime.Now;
        _time.Text = now.ToString(Shell.Settings.Use24Hours ? "HH:mm" : "hh:mm");
        var text = now.ToString("dddd, d 'de' MMMM", Dates.PtBr);
        _date.Text = char.ToUpper(text[0]) + text[1..];
    }
}

public sealed class HabitsCard : DeskCard
{
    private readonly StackPanel _rows = new();

    public HabitsCard(Shell shell) : base(shell)
    {
        Width = 300;
        Child = _rows;
    }

    public override void Refresh()
    {
        _rows.Children.Clear();
        var monday = DeskData.Monday(Today);
        Grid Row(UIElement first, Func<int, UIElement> day)
        {
            var grid = new Grid { Margin = new Thickness(0, 1, 0, 1) };
            grid.ColumnDefinitions.Add(new ColumnDefinition());
            for (var i = 0; i < 7; i++) grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(25) });
            grid.Children.Add(first);
            for (var i = 0; i < 7; i++)
            {
                var cell = day(i);
                Grid.SetColumn(cell, i + 1);
                grid.Children.Add(cell);
            }
            return grid;
        }
        _rows.Children.Add(Row(Label("Esta semana", 13, false, FontWeights.SemiBold), i =>
        {
            var letter = Label("STQQSSD"[i].ToString(), 11, true);
            letter.HorizontalAlignment = HorizontalAlignment.Center;
            if (monday.AddDays(i) == Today) { letter.FontWeight = FontWeights.Bold; letter.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush"); }
            return letter;
        }));
        foreach (var habit in Shell.Desk.Habits)
        {
            var name = Label(habit.Name);
            name.VerticalAlignment = VerticalAlignment.Center;
            name.TextWrapping = TextWrapping.NoWrap;
            name.TextTrimming = TextTrimming.CharacterEllipsis;
            var menu = new ContextMenu();
            var rename = new MenuItem { Header = "Renomear…" };
            rename.Click += (_, _) =>
            {
                if (Views.Prompt.Ask("Hábito", habit.Name) is { Length: > 0 } text) { habit.Name = text; Shell.SaveDesk(); }
            };
            var remove = new MenuItem { Header = "Apagar" };
            remove.Click += (_, _) => { Shell.Desk.Habits.Remove(habit); Shell.SaveDesk(); };
            menu.Items.Add(rename);
            menu.Items.Add(remove);
            name.ContextMenu = menu;
            name.Background = Brushes.Transparent;
            _rows.Children.Add(Row(name, i =>
            {
                var day = monday.AddDays(i);
                var done = habit.Days.Contains(DeskData.Key(day));
                var heart = Small(done ? "♥" : "♡", $"{habit.Name}, {day:dd/MM}: {(done ? "feito" : "não feito")}", () => { Shell.Desk.Toggle(habit, day); Shell.SaveDesk(); });
                heart.Padding = new Thickness(0);
                heart.FontSize = 16;
                heart.SetResourceReference(Control.ForegroundProperty, done ? "AccentBrush" : "Text2Brush");
                return heart;
            }));
        }
        if (Shell.Desk.Habits.Count < 6)
        {
            var add = Small("+ hábito", "Novo hábito", () =>
            {
                if (Views.Prompt.Ask("Novo hábito") is { Length: > 0 } text) { Shell.Desk.Habits.Add(new Habit { Name = text }); Shell.SaveDesk(); }
            });
            add.HorizontalAlignment = HorizontalAlignment.Left;
            add.Margin = new Thickness(-8, 4, 0, -4);
            _rows.Children.Add(add);
        }
    }
}

public sealed class WaterCard : DeskCard
{
    private const string Heart = "M50,88 C20,66 4,48 4,30 C4,15 15,5 28,5 C38,5 46,11 50,19 C54,11 62,5 72,5 C85,5 96,15 96,30 C96,48 80,66 50,88 Z";
    private readonly System.Windows.Shapes.Path _fill = new() { Data = Geometry.Parse(Heart) };
    private readonly TextBlock _count = Label("", 13);

    public WaterCard(Shell shell) : base(shell)
    {
        Width = 160;
        var outline = new System.Windows.Shapes.Path { Data = Geometry.Parse(Heart), StrokeThickness = 3 };
        outline.SetResourceReference(Shape.StrokeProperty, "AccentBrush");
        _fill.SetResourceReference(Shape.FillProperty, "AccentBrush");
        var heart = new Canvas { Width = 100, Height = 92 };
        heart.Children.Add(_fill);
        heart.Children.Add(outline);
        var stack = new StackPanel();
        stack.Children.Add(new Viewbox { Child = heart, Height = 70 });
        _count.HorizontalAlignment = HorizontalAlignment.Center;
        _count.Margin = new Thickness(0, 8, 0, 4);
        stack.Children.Add(_count);
        var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center };
        buttons.Children.Add(Small("−", "Tirar um copo", () => { Shell.Desk.AddCup(Today, -1); Shell.SaveDesk(); }));
        buttons.Children.Add(Small("+ copo", "Mais um copo", () => { Shell.Desk.AddCup(Today, 1); Shell.SaveDesk(); }));
        stack.Children.Add(buttons);
        Child = stack;
    }

    public override void Refresh()
    {
        var cups = Shell.Desk.CupsOn(Today);
        var level = cups / (double)Math.Max(1, Shell.Desk.CupGoal);
        _fill.Clip = new RectangleGeometry(new Rect(0, 92 * (1 - level), 100, 92 * level));
        _count.Text = $"{cups} de {Shell.Desk.CupGoal} copos";
    }
}

public sealed class MoonWidget : DeskCard
{
    private readonly System.Windows.Shapes.Path _lit = new() { Fill = new SolidColorBrush(Color.FromRgb(0xF6, 0xEF, 0xDA)) };
    private readonly TextBlock _name = Label("", 13, false, FontWeights.SemiBold), _next = Label("", 11.5, true);

    public MoonWidget(Shell shell) : base(shell)
    {
        Width = 160;
        var disc = new Canvas { Width = 70, Height = 70, HorizontalAlignment = HorizontalAlignment.Center };
        disc.Children.Add(new Ellipse { Width = 70, Height = 70, Fill = new SolidColorBrush(Color.FromArgb(0x38, 0xB8, 0xC4, 0xE0)) });
        disc.Children.Add(_lit);
        var stack = new StackPanel();
        stack.Children.Add(disc);
        _name.TextAlignment = _next.TextAlignment = TextAlignment.Center;
        _name.Margin = new Thickness(0, 10, 0, 2);
        stack.Children.Add(_name);
        stack.Children.Add(_next);
        Child = stack;
    }

    public override void Refresh()
    {
        var phase = Moon.Phase(DateTime.UtcNow);
        _name.Text = Moon.Name(phase);
        var days = Moon.DaysToFull(phase);
        _next.Text = days == 0 ? "Cheia hoje" : $"Cheia em {days} dia{(days == 1 ? "" : "s")}";
        const double r = 35;
        var width = Math.Abs(Math.Cos(2 * Math.PI * phase)) * r;
        var waxing = phase < 0.5;
        var bright = phase is > 0.25 and < 0.75;
        var figure = new PathFigure { StartPoint = new Point(r, 0), IsClosed = true };
        figure.Segments.Add(new ArcSegment(new Point(r, 2 * r), new Size(r, r), 0, false, waxing ? SweepDirection.Clockwise : SweepDirection.Counterclockwise, true));
        figure.Segments.Add(new ArcSegment(new Point(r, 0), new Size(Math.Max(0.1, width), r), 0, false,
            waxing == bright ? SweepDirection.Clockwise : SweepDirection.Counterclockwise, true));
        _lit.Data = new PathGeometry([figure]);
    }
}

public sealed class CountdownCard : DeskCard
{
    private readonly DotText _days = new(8);
    private readonly TextBlock _title = Label("", 12.5, true);

    public CountdownCard(Shell shell) : base(shell)
    {
        Width = 160;
        _days.HorizontalAlignment = HorizontalAlignment.Center;
        _title.TextAlignment = TextAlignment.Center;
        _title.Margin = new Thickness(0, 10, 0, 4);
        var stack = new StackPanel();
        stack.Children.Add(_days);
        stack.Children.Add(_title);
        var edit = Small("Editar", "Editar contagem", Edit);
        edit.HorizontalAlignment = HorizontalAlignment.Center;
        stack.Children.Add(edit);
        Child = stack;
    }

    private void Edit()
    {
        if (Views.Prompt.Ask("Contagem para o quê?", Shell.Desk.CountdownTitle) is not { } title) return;
        var shown = DateOnly.TryParseExact(Shell.Desk.CountdownDate, "yyyy-MM-dd", out var saved) ? saved.ToString("dd/MM/yyyy") : "";
        if (Views.Prompt.Ask("Data (dia/mês/ano)", shown) is not { } typed) return;
        if (!DateOnly.TryParseExact(typed, ["d/M/yyyy", "dd/MM/yyyy"], Dates.PtBr, System.Globalization.DateTimeStyles.None, out var date)) return;
        (Shell.Desk.CountdownTitle, Shell.Desk.CountdownDate) = (title, DeskData.Key(date));
        Shell.SaveDesk();
    }

    public override void Refresh()
    {
        var left = Shell.Desk.DaysLeft(Today);
        _days.Text = left is >= 0 ? left.Value.ToString() : "--";
        _title.Text = left switch
        {
            null => "Escolha uma data",
            < 0 => Shell.Desk.CountdownTitle + " já passou",
            0 => "É hoje: " + Shell.Desk.CountdownTitle,
            _ => $"dia{(left == 1 ? "" : "s")} para {Shell.Desk.CountdownTitle}",
        };
    }
}

public sealed class PhotosCard : DeskCard
{
    private readonly Canvas _pile = new() { Width = 210, Height = 190 };
    private int _turn;
    private string _shown = "?";

    public PhotosCard(Shell shell) : base(shell)
    {
        var stack = new StackPanel();
        stack.Children.Add(_pile);
        var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center };
        buttons.Children.Add(Small("Escolher fotos", "Escolher fotos", Choose));
        buttons.Children.Add(Small("Próxima", "Próxima foto", () => { _turn++; Refresh(); }));
        stack.Children.Add(buttons);
        Child = stack;
    }

    private void Choose()
    {
        var dialog = new OpenFileDialog { Title = "Fotos para o widget", Multiselect = true, Filter = "Imagens|*.jpg;*.jpeg;*.png;*.bmp;*.gif" };
        if (dialog.ShowDialog() != true) return;
        Shell.Desk.Photos = [.. dialog.FileNames.Take(12)];
        _turn = 0;
        Shell.SaveDesk();
    }

    public override void Refresh()
    {
        var photos = Shell.Desk.Photos.Where(File.Exists).ToList();
        var key = _turn + "|" + string.Join("|", photos);
        if (key == _shown) return;
        _shown = key;
        _pile.Children.Clear();
        var count = Math.Clamp(photos.Count, 1, 3);
        for (var i = count - 1; i >= 0; i--)
        {
            var picture = new Border { Width = 128, Height = 128, Background = new SolidColorBrush(Color.FromRgb(0xD9, 0xDD, 0xEA)) };
            if (photos.Count > 0 && Load(photos[(_turn + i) % photos.Count]) is { } source)
                picture.Background = new ImageBrush(source) { Stretch = Stretch.UniformToFill };
            var frame = new Border
            {
                Background = Brushes.White, Padding = new Thickness(8, 8, 8, 26), Child = picture,
                RenderTransformOrigin = new Point(.5, .5), RenderTransform = new RotateTransform(i == 0 ? -3 : i == 1 ? 7 : -10),
                Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 10, ShadowDepth = 2, Opacity = .35 },
            };
            Canvas.SetLeft(frame, 33 + (i == 1 ? 24 : i == 2 ? -22 : 0));
            Canvas.SetTop(frame, 10 + i * 4);
            _pile.Children.Add(frame);
        }
    }

    private static BitmapImage? Load(string path)
    {
        try
        {
            var image = new BitmapImage();
            image.BeginInit();
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.DecodePixelWidth = 260;
            image.UriSource = new Uri(path);
            image.EndInit();
            image.Freeze();
            return image;
        }
        catch (Exception e) when (e is IOException or NotSupportedException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException) { return null; }
    }
}

public sealed class NoteWidget : DeskCard
{
    private readonly TextBlock _text = Label("", 14);

    public NoteWidget(Shell shell) : base(shell)
    {
        Width = 200;
        MinHeight = 120;
        var stack = new StackPanel();
        stack.Children.Add(_text);
        var edit = Small("Escrever", "Editar nota", () =>
        {
            if (Views.Prompt.Ask("Nota", Shell.Desk.Note) is { } text) { Shell.Desk.Note = text; Shell.SaveDesk(); }
        });
        edit.HorizontalAlignment = HorizontalAlignment.Left;
        edit.Margin = new Thickness(-8, 10, 0, 0);
        stack.Children.Add(edit);
        Child = stack;
    }

    public override void Refresh() => _text.Text = Shell.Desk.Note.Length > 0 ? Shell.Desk.Note : "Anote algo aqui.";
}

/// <summary>Gatinho em pixel art própria. Fica sem cartão, por cima da dock.</summary>
public sealed class CatCard : DeskCard
{
    // o contorno: k = pelo, o = olho, p = focinho, . = vazio
    private static readonly string[] Sitting =
    [
        "..k......k....", "..kk....kk....", "..kkkkkkkk....", "..kkkkkkkk....", "..kokkkkok....", "..kkkppkkk....",
        "...kkkkkk.....", "..kkkkkkkk..k.", "..kkkkkkkk...k", "..kkkkkkkk...k", "..kkkkkkkkkkk.", "..kk....kk....",
    ];
    private static readonly string[] Sleeping =
    [
        "..............", "..............", "..............", "..............", "..............", "..k...k.......",
        "..kkkkk.......", "..kkkkkkkkk...", "..k-kk-kkkkk..", "..kkppkkkkkkk.", "..kkkkkkkkkkk.", "...kkkkkkkkk..",
    ];
    private readonly Canvas _canvas = new();
    private readonly TextBlock _heart = new() { Text = "♥", FontSize = 18, Foreground = new SolidColorBrush(Color.FromRgb(0xFF, 0x7E, 0x9D)), Visibility = Visibility.Hidden, HorizontalAlignment = HorizontalAlignment.Center };
    private string _drawn = "";
    private long _happy;

    public CatCard(Shell shell) : base(shell)
    {
        ClearValue(StyleProperty);
        Background = new SolidColorBrush(Color.FromArgb(1, 0, 0, 0)); // recebe o clique
        var stack = new StackPanel();
        stack.Children.Add(_heart);
        stack.Children.Add(_canvas);
        Child = stack;
        Cursor = Cursors.Hand;
        ToolTip = "Clique para dar um petisco";
        MouseLeftButtonUp += (_, _) => Shell.FeedCat();
    }

    public void Purr() { _happy = Environment.TickCount64 + 2500; Refresh(); }

    public override void Refresh() => Draw(0, false);

    /// <summary>Chamado pela animação: para onde olhar (-1, 0, 1) e se está piscando.</summary>
    public void Draw(int look, bool blink)
    {
        var happy = Environment.TickCount64 < _happy;
        _heart.Visibility = happy ? Visibility.Visible : Visibility.Hidden;
        var asleep = Shell.Settings.CatMode == "soneca" && !happy;
        var size = 4 + Math.Clamp(Shell.Settings.CatSize, 0, 2);
        var key = $"{asleep}{size}{look}{blink}{happy}{Shell.Settings.CatColor}";
        if (key == _drawn) return;
        _drawn = key;
        var fur = Shell.Settings.CatColor switch { "laranja" => Color.FromRgb(0xE8, 0x93, 0x4A), "branco" => Color.FromRgb(0xF1, 0xEE, 0xEA), _ => Color.FromRgb(0x1E, 0x1D, 0x27) };
        var brush = new SolidColorBrush(fur);
        var eye = new SolidColorBrush(Shell.Settings.CatColor == "preto" ? Color.FromRgb(0xC9, 0xF2, 0x6B) : Color.FromRgb(0x2B, 0x2A, 0x33));
        var nose = new SolidColorBrush(Color.FromRgb(0xFF, 0x9D, 0xAE));
        var art = asleep ? Sleeping : Sitting;
        _canvas.Children.Clear();
        _canvas.Width = art[0].Length * size;
        _canvas.Height = art.Length * size;
        void Put(int x, int y, Brush color, double height = 1)
        {
            var square = new Rectangle { Width = size, Height = size * height, Fill = color, SnapsToDevicePixels = true };
            Canvas.SetLeft(square, x * size);
            Canvas.SetTop(square, y * size + (1 - height) * size);
            _canvas.Children.Add(square);
        }
        for (var y = 0; y < art.Length; y++)
            for (var x = 0; x < art[y].Length; x++)
            {
                var c = art[y][x];
                if (c == '.') continue;
                Put(x, y, brush);
                if (c == 'p') Put(x, y, nose, .6);
                if (c == '-') Put(x, y, nose, .2);
            }
        if (asleep) return;
        foreach (var x in new[] { 3, 8 }) Put(x + look, 4, eye, blink || happy ? .3 : 1);
    }
}
