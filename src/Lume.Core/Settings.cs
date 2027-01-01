using System.Text.Json;
using System.Text.Json.Serialization;

namespace Lume.Core;

public enum HAlign { Left, Center, Right }
public enum VAlign { Top, Bottom }

/// <summary>Posição de um widget: monitor, âncora e deslocamento em unidades independentes de DPI.</summary>
public sealed class Placement
{
    public string? Monitor { get; set; }
    public HAlign H { get; set; }
    public VAlign V { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public bool Visible { get; set; } = true;
    public bool AlwaysOnTop { get; set; }
    public Placement Clone() => (Placement)MemberwiseClone();
}

public sealed class DockEntry
{
    public string Id { get; set; } = Guid.NewGuid().ToString("n");
    public string Name { get; set; } = "";
    /// <summary>Caminho de atalho/programa/pasta ou endereço https.</summary>
    public string Target { get; set; } = "";
}

public sealed class AppSettings
{
    public const string Dots = "pontos", Habits = "habitos", Water = "agua", MoonCard = "lua",
        Countdown = "contagem", Photos = "fotos", NoteCard = "nota", Cat = "gato";
    public const string Clock = "relogio", Today = "hoje", Dock = "dock", TopBar = "faixa", Music = "musica";

    public int Schema { get; set; } = 1;
    public bool FirstRunDone { get; set; }
    public bool CloseHintShown { get; set; }
    public bool RightSide { get; set; }
    public bool Use24Hours { get; set; } = true;
    public bool ShowSeconds { get; set; }
    public bool Solid { get; set; }
    public bool Acrylic { get; set; } = true;
    public bool DarkControls { get; set; } = true;
    public double TextScale { get; set; } = 1;
    public bool DockMagnify { get; set; } = true;
    /// <summary>0 pequeno, 1 médio, 2 grande.</summary>
    public int DockSize { get; set; } = 1;
    /// <summary>"atras" dos apps, "visivel" sobre eles, ou "recolher" na borda.</summary>
    public string DockMode { get; set; } = "atras";
    public bool DockRunning { get; set; } = true;
    public bool DockSystem { get; set; } = true;
    public bool ReduceMotion { get; set; }
    public string Look { get; set; } = "rosa";
    /// <summary>"claro", "escuro" ou "auto" (escuro das 18h às 6h).</summary>
    public string ThemeMode { get; set; } = "claro";
    /// <summary>Animações com um pequeno rebote.</summary>
    public bool LiquidMotion { get; set; } = true;
    /// <summary>Esconder a barra do Windows enquanto a dock do Lume está ativa.</summary>
    public bool HideTaskbar { get; set; }
    public bool ReleaseTaskbarSpace { get; set; }
    public bool ChatAlerts { get; set; }
    /// <summary>Buscar letras sincronizadas (envia faixa e artista ao LRCLIB).</summary>
    public bool Lyrics { get; set; } = true;
    /// <summary>Histórico do que foi copiado, só na memória. Desligado até a pessoa ligar.</summary>
    public bool ClipboardHistory { get; set; }
    /// <summary>Arquivos deixados na prateleira da ilha (só os caminhos).</summary>
    public List<string> Shelf { get; set; } = [];
    public string Scene { get; set; } = "";
    /// <summary>"nenhum", "chuva", "neve", "vagalumes" ou "estrelas".</summary>
    public string Effect { get; set; } = "nenhum";
    /// <summary>Papel de parede que havia antes do Lume trocar.</summary>
    public string? PreviousWallpaper { get; set; }
    /// <summary>Abrir pastas e Win+E no Arquivos do Lume.</summary>
    public bool DefaultFiles { get; set; }
    public string CatColor { get; set; } = "preto";
    /// <summary>"olha", "passeia" ou "soneca".</summary>
    public string CatMode { get; set; } = "olha";
    public int CatSize { get; set; } = 1;
    public string LastSection { get; set; } = "aparencia";
    public List<string> FileFavorites { get; set; } = [];
    public List<DockEntry> DockItems { get; set; } = [];
    public Dictionary<string, Placement> Widgets { get; set; } = Defaults(false);

    public static Dictionary<string, Placement> Defaults(bool right) => new()
    {
        [Clock] = new() { H = right ? HAlign.Right : HAlign.Left, X = 56, Y = 52 },
        [Today] = new() { H = right ? HAlign.Right : HAlign.Left, X = 56, Y = 208 },
        [Dock] = new() { H = HAlign.Center, V = VAlign.Bottom, Y = 16 },
        [Music] = new() { H = right ? HAlign.Right : HAlign.Left, X = 56, Y = 490 },
        [TopBar] = new() { H = HAlign.Center, Y = 0, AlwaysOnTop = true },
        [Dots] = new() { H = HAlign.Left, X = 360, Y = 52, Visible = false },
        [Habits] = new() { H = HAlign.Left, X = 360, Y = 250, Visible = false },
        [Photos] = new() { H = HAlign.Right, X = 56, Y = 52, Visible = false },
        [MoonCard] = new() { H = HAlign.Right, X = 232, Y = 300, Visible = false },
        [Countdown] = new() { H = HAlign.Right, X = 56, Y = 300, Visible = false },
        [Water] = new() { H = HAlign.Right, X = 56, Y = 500, Visible = false },
        [NoteCard] = new() { H = HAlign.Right, X = 232, Y = 500, Visible = false },
        [Cat] = new() { H = HAlign.Center, V = VAlign.Bottom, X = 240, Y = 76, Visible = false, AlwaysOnTop = true },
    };

    public Placement Widget(string id)
    {
        if (!Widgets.TryGetValue(id, out var p)) Widgets[id] = p = Defaults(RightSide)[id];
        return p;
    }

    public void ChooseSide(bool right)
    {
        RightSide = right;
        foreach (var id in new[] { Clock, Today, Music })
        {
            var p = Widget(id);
            var d = Defaults(right)[id];
            (p.H, p.V, p.X, p.Y) = (d.H, d.V, d.X, d.Y);
        }
    }
}

/// <summary>Grava de forma atômica e mantém a última versão boa em .bak.</summary>
public sealed class SettingsFile(string folder)
{
    private readonly string _path = Path.Combine(folder, "preferencias.json");
    private static readonly JsonSerializerOptions Options = new() { WriteIndented = true, Converters = { new JsonStringEnumConverter() } };
    public bool Recovered { get; private set; }

    public AppSettings Load()
    {
        foreach (var file in new[] { _path, _path + ".bak" })
        {
            if (!File.Exists(file)) continue;
            try
            {
                if (JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(file), Options) is { Widgets: not null, DockItems: not null } s)
                {
                    Recovered = file != _path;
                    s.TextScale = Math.Clamp(s.TextScale, 0.9, 1.4);
                    s.FileFavorites ??= [];
                    s.DockSize = Math.Clamp(s.DockSize, 0, 2);
                    return s;
                }
            }
            catch (Exception e) when (e is JsonException or IOException) { }
            Recovered = true;
        }
        if (Recovered && File.Exists(_path)) File.Copy(_path, _path + ".corrompido", true);
        return new AppSettings();
    }

    public void Save(AppSettings s)
    {
        Directory.CreateDirectory(folder);
        var tmp = _path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(s, Options));
        if (File.Exists(_path)) File.Replace(tmp, _path, _path + ".bak");
        else File.Move(tmp, _path);
    }
}
