using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Interop;
using System.Windows.Shell;
using System.Runtime.InteropServices;
using Lume.Desktop.Interop;
using Lume.Core;
using Lume.Desktop.Services;

namespace Lume.Desktop.Views;

public partial class FilesWindow : Window
{
    private readonly Shell _shell;
    private sealed class Page(FilesPane left)
    {
        public readonly FilesPane Left = left;
        public FilesPane? Right;
        public bool Split;
        public double Ratio = .5;
        public FilesPane Active = left;
    }

    private readonly List<Page> _pages = [];
    private Page _page;
    private FilesPane Active => _page.Active;
    private FilesNavigation _nav => Active.Navigation;
    private List<string> Favorites => _shell.Settings.FileFavorites;
    private string? Here => Active.Here;
    private static string Profile => Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    private static readonly StringComparer Paths = StringComparer.OrdinalIgnoreCase;

    [DllImport("shell32.dll")]
    private static extern int SHGetKnownFolderPath(in Guid id, uint flags, nint token, out nint path);

    private static string Downloads()
    {
        // KF_FLAG_DONT_VERIFY evita sondar uma unidade redirecionada na thread da interface.
        var id = new Guid("374DE290-123F-4565-9164-39C4925E467B");
        var result = SHGetKnownFolderPath(id, 0x4000, 0, out var path);
        try { if (result >= 0 && Marshal.PtrToStringUni(path) is { Length: > 0 } name) return name; }
        finally { Marshal.FreeCoTaskMem(path); }
        return Path.Combine(Profile, "Downloads");
    }
    private readonly string _downloads = Downloads();

    internal FilesWindow(Shell shell)
    {
        _shell = shell;
        InitializeComponent();
        Width = Math.Min(Width, SystemParameters.WorkArea.Width * .95);
        Height = Math.Min(Height, SystemParameters.WorkArea.Height * .95);
        SourceInitialized += (_, _) => ApplyMaterial();
        StateChanged += (_, _) =>
        {
            var full = WindowState == WindowState.Maximized;
            MaxButton.Content = full ? "\uE923" : "\uE922";
            MaxButton.ToolTip = full ? "Restaurar" : "Maximizar";
            System.Windows.Automation.AutomationProperties.SetName(MaxButton, (string)MaxButton.ToolTip);
        };
        TabScroll.PreviewMouseWheel += (_, e) =>
        {
            TabScroll.ScrollToHorizontalOffset(TabScroll.HorizontalOffset - e.Delta);
            e.Handled = true;
        };
        _page = new Page(CreatePane(false)) { Right = CreatePane(true), Split = true };
        Divider.DragCompleted += (_, _) =>
        {
            var total = LeftCol.ActualWidth + RightCol.ActualWidth;
            if (total > 0) _page.Ratio = LeftCol.ActualWidth / total;
        };
        _pages.Add(_page);
        Mount();
        Closed += (_, _) =>
        {
            foreach (var page in _pages) { page.Left.Cancel(); page.Right?.Cancel(); }
        };
    }

    internal void Start(string? path)
    {
        _page.Left.Navigate(path ?? _downloads);
        var pictures = Environment.GetFolderPath(Environment.SpecialFolder.MyPictures, Environment.SpecialFolderOption.DoNotVerify);
        _page.Right!.Navigate(string.IsNullOrEmpty(pictures) ? Profile : pictures);
    }

    internal void ApplyMaterial()
    {
        var handle = new WindowInteropHelper(this).Handle;
        if (handle == 0) return;
        var settings = _shell.Settings;
        var look = Looks.Find(settings.Look);
        var dark = Looks.AlwaysDark(look.Id) || Looks.IsDark(settings.ThemeMode, DateTime.Now);
        var high = SystemParameters.HighContrast;
        var solid = settings.Solid || high;
        var acrylic = GlassHost.SetBackdrop(handle, dark, !solid && settings.Acrylic && GlassHost.CanBlur);
        var chrome = WindowChrome.GetWindowChrome(this);
        if (chrome.IsFrozen) { chrome = (WindowChrome)chrome.Clone(); WindowChrome.SetWindowChrome(this, chrome); }
        chrome.GlassFrameThickness = acrylic ? WindowChrome.GlassFrameCompleteThickness : new Thickness(0);
        // O vidro é aplicado à janela inteira. Camadas mais densas sob os nomes
        // mantêm o texto legível. Sem composição, a base do tema fica opaca.
        Background = high ? SystemColors.WindowBrush : acrylic ? Brushes.Transparent : (Brush)FindResource("SurfaceBrush");
        Resources["FileGlassBrush"] = FindResource(acrylic ? "FrostBrush" : "GlassBrush");
        SolidColorBrush Layer(string key, byte alpha)
        {
            var color = ((SolidColorBrush)FindResource(key)).Color;
            color.A = solid ? (byte)255 : alpha;
            return new SolidColorBrush(color);
        }
        Resources["FilePaperBrush"] = Layer("SurfaceBrush", 221);
        Resources["FileSideBrush"] = Layer("SurfaceBrush", 95);
        Resources["FileBarBrush"] = Layer("SurfaceBrush", 137);
        Resources["FileTabsBrush"] = solid ? FindResource("PanelBrush") : Layer("AccentBrush", 32);
        Resources["FileSelectionBrush"] = high ? SystemColors.HighlightBrush :
            solid ? FindResource("AccentBrush") : Layer("HoverBrush", dark ? (byte)52 : (byte)175);
        Resources["FileSelectedText"] = high ? SystemColors.HighlightTextBrush : FindResource(solid ? "OnAccentBrush" : "TextBrush");
    }

    private void MinimizeClick(object sender, RoutedEventArgs e) => SystemCommands.MinimizeWindow(this);
    private void MaximizeClick(object sender, RoutedEventArgs e)
    {
        if (WindowState == WindowState.Maximized) SystemCommands.RestoreWindow(this);
        else SystemCommands.MaximizeWindow(this);
    }
    private void CloseClick(object sender, RoutedEventArgs e) => Close();
    private void SortClick(object sender, RoutedEventArgs e) => Active.SortByName();

    private FilesPane CreatePane(bool grid)
    {
        var pane = new FilesPane(grid);
        pane.Activated += p =>
        {
            if (p == Active || p != _page.Left && (!_page.Split || p != _page.Right)) return;
            _page.Active = p;
            EndEdit();
            Controls();
        };
        pane.Changed += p => { if (p == Active) Controls(); else DrawTabs(); };
        return pane;
    }

    private void Mount()
    {
        EndEdit();
        var split = _page.Split;
        LeftHost.Content = _page.Left;
        RightHost.Content = split ? _page.Right : null;
        Divider.Visibility = split ? Visibility.Visible : Visibility.Collapsed;
        LeftCol.Width = new GridLength(split ? _page.Ratio : 1, GridUnitType.Star);
        RightCol.MinWidth = split ? 215 : 0;
        RightCol.Width = split ? new GridLength(1 - _page.Ratio, GridUnitType.Star) : new GridLength(0);
        Controls();
    }

    public void OpenFolder(string path) => Navigate(path);
    private void Navigate(string? path, int direction = 0)
    {
        EndEdit();
        Active.Navigate(path, direction);
    }

    private void Filter(object sender, TextChangedEventArgs e)
    {
        if (!IsLoaded) return;
        Hint.Visibility = Search.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
        if (Active.Filter != Search.Text) Active.ApplyFilter(Search.Text);
    }

    private void ToggleView(object sender, RoutedEventArgs e) => Active.Toggle();
    private void ToggleSide(object sender, RoutedEventArgs e) =>
        SideColumn.Width = new GridLength(SideColumn.Width.Value > 0 ? 0 : 204);

    private void SplitClick(object sender, RoutedEventArgs e)
    {
        if (_page.Right == null) { OpenBeside(sender, e); return; }
        _page.Split = !_page.Split;
        _page.Active = _page.Left;
        Mount();
        Active.FocusList();
    }

    private void OpenBeside(object sender, RoutedEventArgs e)
    {
        var target = Active.Selected is { Folder: true } folder ? folder.FullName : Here;
        if (target == null) return;
        _page.Right ??= CreatePane(true);
        _page.Split = true;
        _page.Active = Active == _page.Left ? _page.Right : _page.Left;
        Mount();
        Navigate(target);
    }

    private void OpenClick(object sender, RoutedEventArgs e)
    {
        if (Active.Selected == null) Notice.Text = "Selecione um item.";
        else Active.OpenSelected();
    }
    private void OpenExplorer(object sender, RoutedEventArgs e) => Active.OpenExplorer();
    private void Home(object sender, RoutedEventArgs e) => Navigate(Profile);
    private void SettingsClick(object sender, RoutedEventArgs e) => _shell.OpenPanel("aparencia");
    private void CopyPath(object sender, RoutedEventArgs e)
    {
        if ((Active.Selected?.FullName ?? Here) is not { } path) return;
        try { Clipboard.SetText(path); Notice.Text = "Caminho copiado."; }
        catch (System.Runtime.InteropServices.COMException) { Notice.Text = "Tente copiar de novo."; }
    }

    private void NewTab(object sender, RoutedEventArgs e)
    {
        var path = Here ?? Profile;
        var page = new Page(CreatePane(Active.IsGrid));
        _pages.Add(page);
        Switch(page);
        Navigate(path);
        TabScroll.ScrollToRightEnd();
    }

    private void Switch(Page page)
    {
        if (page == _page) return;
        _page = page;
        Mount();
    }

    private void CloseTab(Page page)
    {
        if (!_pages.Contains(page)) return;
        if (_pages.Count == 1) { Close(); return; }
        var index = _pages.IndexOf(page);
        page.Left.Cancel();
        page.Right?.Cancel();
        _pages.Remove(page);
        if (page == _page) Switch(_pages[Math.Min(index, _pages.Count - 1)]);
        else Controls();
    }

    private void DrawTabs()
    {
        Tabs.Children.Clear();
        foreach (var page in _pages)
        {
            var path = page.Left.Here;
            var label = path == null ? "Nova aba" : Label(path);
            if (page.Split && page.Right?.Here is { } other) label += "  |  " + Label(other);
            var row = new StackPanel { Orientation = Orientation.Horizontal };
            var tab = new Button { Width = 186, Padding = new Thickness(10,4,4,4), HorizontalContentAlignment = HorizontalAlignment.Left, Content = new TextBlock { Text = label, FontWeight = page == _page ? FontWeights.SemiBold : FontWeights.Normal,
                TextTrimming = TextTrimming.CharacterEllipsis, MaxWidth = 144 }, ToolTip = label };
            var title = (TextBlock)tab.Content;
            tab.Content = null;
            var heading = new StackPanel { Orientation = Orientation.Horizontal };
            var icon = new TextBlock { Text = Paths.Equals(path, _downloads) ? "\uE896" : "\uE8B7",
                VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0,0,9,0) };
            icon.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
            icon.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush");
            heading.Children.Add(icon);
            heading.Children.Add(title);
            tab.Content = heading;
            System.Windows.Automation.AutomationProperties.SetName(tab, label);
            tab.Click += (_, _) => Switch(page);
            row.Children.Add(tab);
            var close = new Button { Content = "×", ToolTip = "Fechar aba (Ctrl+W)", Width = 32,
                Height = 32, FontSize = 18, Padding = new Thickness(0) };
            System.Windows.Automation.AutomationProperties.SetName(close, "Fechar aba " + path);
            row.PreviewMouseDown += (_, e) =>
            {
                if (e.ChangedButton == MouseButton.Middle) { e.Handled = true; CloseTab(page); }
            };
            close.Click += (_, _) => CloseTab(page);
            row.Children.Add(close);
            var frame = new Border { Child = row, CornerRadius = new CornerRadius(9,9,0,0), Margin = new Thickness(3,0,0,0) };
            if (page == _page) frame.SetResourceReference(Border.BackgroundProperty, "FilePaperBrush");
            Tabs.Children.Add(frame);
        }
    }

    private void Controls()
    {
        DrawTabs();
        _page.Left.SetActive(Active == _page.Left);
        _page.Right?.SetActive(Active == _page.Right);
        ViewMode.Content = Active.IsGrid ? "☷  Lista" : "⊞  Grade";
        SplitButton.ToolTip = _page.Split ? "Recolher painel direito (F6)" : "Mostrar dois painéis (F6)";
        SplitButton.SetResourceReference(BackgroundProperty, _page.Split ? "AccentBrush" : "FileBarBrush");
        SplitButton.SetResourceReference(ForegroundProperty, _page.Split ? "OnAccentBrush" : "TextBrush");
        Search.Text = Active.Filter;
        Hint.Visibility = Search.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
        Notice.Text = "";
        Back.IsEnabled = _nav.CanBack;
        Forward.IsEnabled = _nav.CanForward;
        Up.IsEnabled = Here != null && Path.GetDirectoryName(Here) != null;
        Explorer.IsEnabled = Pin.IsEnabled = Here != null;
        Pin.Content = Favorites.Any(x => Paths.Equals(x, Here)) ? "★  Desafixar" : "☆  Fixar";
        Title = Here == null ? "Arquivos do Lume" : $"{Here} — Arquivos do Lume";
        Crumbs.Children.Clear();
        var parts = new Stack<string>();
        for (var part = Here; part != null; part = Path.GetDirectoryName(part)) parts.Push(part);
        foreach (var part in parts)
        {
            if (Crumbs.Children.Count > 0) Crumbs.Children.Add(new TextBlock { Text = "›", VerticalAlignment = VerticalAlignment.Center });
            Crumbs.Children.Add(Link(Label(part), part));
        }

        TrailScroll.ScrollToRightEnd();
        Side.Children.Clear();
        void Heading(string name)
        {
            var heading = new TextBlock { Text = name, FontWeight = FontWeights.SemiBold, Margin = new Thickness(10, 19, 0, 6) };
            heading.SetResourceReference(TextBlock.ForegroundProperty, "Text2Brush");
            Side.Children.Add(heading);
        }
        void Shortcut(string label, string target)
        {
            if (string.IsNullOrWhiteSpace(target)) return;
            var button = Link(label, target);
            button.HorizontalContentAlignment = HorizontalAlignment.Left;
            button.Height = 35;
            button.Margin = new Thickness(0,1,0,1);
            var icon = label switch {
                "Início" => ("\uE80F", "#D57527"), "Downloads" => ("\uE896", "#109A78"),
                "Imagens" => ("\uEB9F", "#3986D2"), "Vídeos" => ("\uE714", "#985ABD"),
                "Músicas" => ("\uE8D6", "#D5526A"), "Área de trabalho" => ("\uE7F4", "#1587AD"),
                "Documentos" => ("\uE8A5", "#6381A0"), _ when target.EndsWith('\\') => ("\uEDA2", "#6381A0"),
                _ => ("\uE8B7", "#CE8815")
            };
            var line = new DockPanel();
            var glyph = new TextBlock { Text = icon.Item1, Width = 26, VerticalAlignment = VerticalAlignment.Center };
            glyph.SetResourceReference(TextBlock.FontFamilyProperty, "IconFont");
            if (!SystemParameters.HighContrast) glyph.Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString(icon.Item2));
            line.Children.Add(glyph);
            line.Children.Add(new TextBlock { Text = label, TextTrimming = TextTrimming.CharacterEllipsis });
            button.Content = line;
            if (Paths.Equals(target, Here))
            {
                button.SetResourceReference(BackgroundProperty, "FilePaperBrush");
                var mark = new Border { Width = 3, Height = 18, CornerRadius = new CornerRadius(2), Margin = new Thickness(-9,0,6,0) };
                mark.SetResourceReference(Border.BackgroundProperty, "AccentBrush");
                line.Children.Insert(0, mark);
                button.FontWeight = FontWeights.SemiBold;
            }
            Side.Children.Add(button);
        }
        Shortcut("Início", Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
        Heading("Fixados");
        Shortcut("Área de trabalho", Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
        Shortcut("Downloads", _downloads);
        Shortcut("Documentos", Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments));
        Shortcut("Imagens", Environment.GetFolderPath(Environment.SpecialFolder.MyPictures));
        Shortcut("Vídeos", Environment.GetFolderPath(Environment.SpecialFolder.MyVideos));
        Shortcut("Músicas", Environment.GetFolderPath(Environment.SpecialFolder.MyMusic));
        if (Favorites.Count > 0) Heading("Favoritos");
        foreach (var path in Favorites.Where(p => !string.IsNullOrWhiteSpace(p))) Shortcut(Label(path), path);
        Heading("Unidades");
        try { foreach (var drive in Environment.GetLogicalDrives()) Shortcut(drive, drive); }
        catch (IOException) { Side.Children.Add(new TextBlock { Text = "Indisponíveis" }); }
    }

    private static string Label(string path) => Path.GetFileName(path) is { Length: > 0 } name ? name : path;
    private Button Link(string name, string path)
    {
        var button = new Button { Content = new TextBlock { Text = name, TextTrimming = TextTrimming.CharacterEllipsis }, ToolTip = path };
        System.Windows.Automation.AutomationProperties.SetName(button, path);
        button.Click += (_, _) => Navigate(path);
        return button;
    }

    private void Favorite(object sender, RoutedEventArgs e)
    {
        if (Here is not { } path) return;
        if (Favorites.RemoveAll(p => Paths.Equals(p, path)) == 0) Favorites.Add(path);
        _shell.Save();
        Controls();
    }

    private void GoBack(object sender, RoutedEventArgs e) => Navigate(null, -1);
    private void GoForward(object sender, RoutedEventArgs e) => Navigate(null, 1);
    private void GoUp(object sender, RoutedEventArgs e) { if (Here != null) Navigate(Path.GetDirectoryName(Here)); }
    private void Reload(object sender, RoutedEventArgs e) => Navigate(Here ?? Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
    private void Edit(object sender, RoutedEventArgs e)
    {
        Trail.Visibility = Visibility.Collapsed;
        Address.Visibility = Visibility.Visible;
        Address.Text = Here ?? "";
        Address.Focus();
        Address.SelectAll();
    }
    private void EndEdit() { Address.Visibility = Visibility.Collapsed; Trail.Visibility = Visibility.Visible; }
    private void LeaveAddress(object sender, KeyboardFocusChangedEventArgs e) => EndEdit();

    private void Keys(object sender, KeyEventArgs e)
    {
        var key = e.Key == Key.System ? e.SystemKey : e.Key;
        // dentro de uma caixa de texto, copiar, colar e apagar são do próprio texto
        if (Keyboard.FocusedElement is not TextBox && Active.Command(key, Keyboard.Modifiers)) { e.Handled = true; return; }
        if (Keyboard.Modifiers == ModifierKeys.Control && key == Key.T) NewTab(this, e);
        else if (Keyboard.Modifiers == ModifierKeys.Control && key == Key.W) CloseTab(_page);
        else if (Keyboard.Modifiers == ModifierKeys.Control && key == Key.Tab)
        {
            Switch(_pages[(_pages.IndexOf(_page) + 1) % _pages.Count]);
            ((FrameworkElement)Tabs.Children[_pages.IndexOf(_page)]).BringIntoView();
        }
        else if (Keyboard.Modifiers == ModifierKeys.Control && key == Key.F) { Search.Focus(); Search.SelectAll(); }
        else if (key == Key.Escape && Search.IsKeyboardFocusWithin) { Search.Clear(); Active.FocusList(); }
        else if (Keyboard.Modifiers == ModifierKeys.Control && key == Key.L) Edit(this, e);
        else if (key == Key.F6 && Keyboard.Modifiers == ModifierKeys.Shift && _page.Split)
            (Active == _page.Left ? _page.Right! : _page.Left).FocusList();
        else if (key == Key.F6 && !e.IsRepeat) SplitClick(this, e);
        else if (key == Key.F5) Reload(this, e);
        else if (Keyboard.Modifiers == ModifierKeys.Alt && key == Key.Left && _nav.CanBack) GoBack(this, e);
        else if (Keyboard.Modifiers == ModifierKeys.Alt && key == Key.Right && _nav.CanForward) GoForward(this, e);
        else if (Keyboard.Modifiers == ModifierKeys.Alt && key == Key.Up && Up.IsEnabled) GoUp(this, e);
        else if (Address.IsKeyboardFocusWithin && key == Key.Enter) Navigate(Address.Text);
        else if (Address.IsKeyboardFocusWithin && key == Key.Escape) { EndEdit(); Active.FocusList(); }
        else if (key == Key.Enter && Active.IsKeyboardFocusWithin) Active.OpenSelected();
        else return;
        e.Handled = true;
    }
}




