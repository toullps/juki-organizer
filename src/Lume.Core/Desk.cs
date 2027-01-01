using System.Text.Json;

namespace Lume.Core;

public sealed class Habit
{
    public string Id { get; set; } = Guid.NewGuid().ToString("n");
    public string Name { get; set; } = "";
    /// <summary>Dias marcados, como "2026-12-31".</summary>
    public HashSet<string> Days { get; set; } = [];
}

/// <summary>Dados dos widgets que vivem só neste computador.</summary>
public sealed class DeskData
{
    public List<Habit> Habits { get; set; } = [new() { Name = "Pilates" }, new() { Name = "Leitura" }, new() { Name = "Skincare" }];
    public string WaterDay { get; set; } = "";
    public int Cups { get; set; }
    public int CupGoal { get; set; } = 8;
    public string CountdownTitle { get; set; } = "";
    public string CountdownDate { get; set; } = "";
    public string Note { get; set; } = "";
    public List<string> Photos { get; set; } = [];
    public int CatMeals { get; set; }

    public static string Key(DateOnly day) => day.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
    public static DateOnly Monday(DateOnly day) => day.AddDays(-(((int)day.DayOfWeek + 6) % 7));

    public int CupsOn(DateOnly day) => WaterDay == Key(day) ? Cups : 0;
    public void AddCup(DateOnly day, int delta)
    {
        Cups = Math.Clamp(CupsOn(day) + delta, 0, CupGoal);
        WaterDay = Key(day);
    }

    public void Toggle(Habit habit, DateOnly day)
    {
        if (!habit.Days.Remove(Key(day))) habit.Days.Add(Key(day));
    }

    /// <summary>Dias que faltam, ou null sem data válida.</summary>
    public int? DaysLeft(DateOnly today) =>
        DateOnly.TryParseExact(CountdownDate, "yyyy-MM-dd", out var date) ? date.DayNumber - today.DayNumber : null;
}

public sealed class DeskFile(string folder)
{
    private readonly string _path = Path.Combine(folder, "widgets.json");

    public DeskData Load()
    {
        try
        {
            if (File.Exists(_path) && JsonSerializer.Deserialize<DeskData>(File.ReadAllText(_path)) is { Habits: not null, Photos: not null } data) return data;
        }
        catch (Exception e) when (e is JsonException or IOException)
        {
            try { File.Copy(_path, _path + ".corrompido", true); } catch (IOException) { }
        }
        return new DeskData();
    }

    public void Save(DeskData data)
    {
        Directory.CreateDirectory(folder);
        File.WriteAllText(_path + ".tmp", JsonSerializer.Serialize(data));
        File.Move(_path + ".tmp", _path, true);
    }
}

public static class Moon
{
    private const double Month = 29.530588853;
    private static readonly DateTime NewMoon = new(2000, 1, 6, 18, 14, 0, DateTimeKind.Utc);

    /// <summary>0 = nova, 0,5 = cheia.</summary>
    public static double Phase(DateTime utc)
    {
        var age = (utc - NewMoon).TotalDays % Month;
        return (age < 0 ? age + Month : age) / Month;
    }

    public static string Name(double phase) => ((int)Math.Round(phase * 8) % 8) switch
    {
        0 => "Lua nova", 1 => "Crescente", 2 => "Quarto crescente", 3 => "Gibosa crescente",
        4 => "Lua cheia", 5 => "Gibosa minguante", 6 => "Quarto minguante", _ => "Minguante"
    };

    public static int DaysToFull(double phase) => (int)Math.Round((0.5 - phase + 1) % 1 * Month);
}

/// <summary>Algarismos pontilhados 5×7, desenho próprio.</summary>
public static class DotFont
{
    private static readonly Dictionary<char, string> Glyphs = new()
    {
        ['0'] = "01110/10001/10001/10001/10001/10001/01110",
        ['1'] = "00100/01100/00100/00100/00100/00100/01110",
        ['2'] = "01110/10001/00001/00010/00100/01000/11111",
        ['3'] = "11110/00001/00001/01110/00001/00001/11110",
        ['4'] = "00010/00110/01010/10010/11111/00010/00010",
        ['5'] = "11111/10000/11110/00001/00001/10001/01110",
        ['6'] = "00110/01000/10000/11110/10001/10001/01110",
        ['7'] = "11111/00001/00010/00100/01000/01000/01000",
        ['8'] = "01110/10001/10001/01110/10001/10001/01110",
        ['9'] = "01110/10001/10001/01111/00001/00010/01100",
        [':'] = "0/0/1/0/1/0/0",
        ['-'] = "000/000/000/111/000/000/000",
    };

    /// <summary>Pontos acesos e a largura total, em células.</summary>
    public static (List<(int X, int Y)> Dots, int Width) Layout(string text)
    {
        var dots = new List<(int, int)>();
        var x = 0;
        foreach (var c in text)
        {
            if (!Glyphs.TryGetValue(c, out var glyph)) continue;
            var rows = glyph.Split('/');
            for (var y = 0; y < rows.Length; y++)
                for (var i = 0; i < rows[y].Length; i++)
                    if (rows[y][i] == '1') dots.Add((x + i, y));
            x += rows[0].Length + 1;
        }
        return (dots, Math.Max(0, x - 1));
    }
}
