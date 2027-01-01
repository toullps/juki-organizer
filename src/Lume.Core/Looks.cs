using System.Globalization;

namespace Lume.Core;

/// <summary>Cores no formato #RRGGBB ou #AARRGGBB.</summary>
public sealed record Palette(string Panel, string Surface, string Field, string Hover, string Text, string Text2, string Accent, string OnAccent, string Outline);

public sealed record Look(string Id, string Name, Palette Light, Palette Dark);

/// <summary>Looks inspirados no Juki (cores de src/themes.css), mais o Lago original do Lume.</summary>
public static class Looks
{
    // bg suave, caixa, tinta, texto fraco, título, preenchimento, borda do preenchimento, sobre o preenchimento
    private static Palette Light(string paper, string box, string ink, string soft, string title, string fill, string edge) =>
        new("#F2" + paper, "#FFFFFF", "#" + box, "#80" + fill, "#" + ink, "#" + soft, "#" + title, "#FFFFFF", "#" + edge);

    private static Palette Dark(string sheet, string box, string ink, string soft, string fill, string line, string on) =>
        new("#F2" + sheet, "#" + sheet, "#" + box, "#33" + fill, "#" + ink, "#" + soft, "#" + fill, "#" + on, "#" + line);

    private static readonly Palette Lago = new("#D618232F", "#18232F", "#22FFFFFF", "#2BFFFFFF", "#F7FAFC", "#CDDAE5", "#FFC1AA", "#2A1B16", "#2EFFFFFF");

    private static readonly Palette Noite = new("#E6141A36", "#141A36", "#24AFC0FF", "#30AFC0FF", "#F4F6FF", "#C3CBEA", "#A9BBFF", "#10153A", "#33AFC0FF");

    public static readonly IReadOnlyList<Look> All =
    [
        new("rosa", "Rosinha", Light("F8ECEF", "F4EEEF", "322F2F", "5F5A5B", "7F535D", "F5DDE3", "EFD1D9"), Dark("232121", "282626", "ECE7E5", "B8AEAC", "D3AAB4", "383132", "2C171E")),
        new("perola", "Pérola", Light("F1EFEF", "F0EFEF", "303030", "5C5B5B", "695F5F", "E8E3E2", "DFD8D8"), Dark("222121", "272626", "E9E8E8", "B2B0B0", "BEB4B4", "343333", "221D1D")),
        new("baunilha", "Baunilha", Light("F4EFE6", "F3F0EA", "31302E", "5C5A57", "735F3D", "EEE3D1", "E6D8C2"), Dark("222120", "272625", "EAE8E4", "B4B0A9", "C7B495", "36332E", "271C0B")),
        new("lavanda", "Lavanda", Light("F2EDF7", "F1EEF5", "302F32", "5C5B60", "6A597F", "E8E0F3", "DFD5ED"), Dark("222123", "272628", "E9E7EC", "B2AFB7", "BEAFD1", "343237", "221A2C")),
        new("ceu", "Céu", Light("E9F1F7", "ECF0F4", "2E3032", "585B5F", "47647C", "D7E6F4", "CADDEE"), Dark("212223", "262728", "E5E9EC", "ABB1B7", "A0BAD2", "2F3438", "11202D")),
        new("jardim", "Jardim", Light("EBF2EC", "EDF1ED", "2F302F", "585B59", "4C6651", "DAE9DD", "CEE0D1"), Dark("212221", "262726", "E6E9E6", "ADB2AD", "A5BEAA", "303431", "142217")),
        new("lago", "Lago", Lago, Lago),
        new("meianoite", "Meia-noite", Noite, Noite),
    ];

    public static bool AlwaysDark(string id) => id is "lago" or "meianoite";

    public static Look Find(string? id) => All.FirstOrDefault(l => l.Id == id) ?? All[0];

    /// <summary>"claro", "escuro" ou "auto" (escuro das 18h às 6h, como no Juki).</summary>
    public static bool IsDark(string mode, DateTime now) => mode == "escuro" || (mode == "auto" && now.Hour is >= 18 or < 6);

    // Sobre o acrílico do sistema, a tonalidade vem do compositor. Na ausência
    // dele, conservar contraste sobre os dois extremos de papel de parede.
    public static (string Top, string Bottom) Glass(Palette palette, bool solid, bool acrylic)
    {
        var rgb = palette.Panel[^6..];
        if (solid) return ("#" + rgb, "#" + rgb);
        var dark = Contrast("#FFFFFF", palette.Surface) > Contrast("#000000", palette.Surface);
        var top = Over(dark ? "#0DFFFFFF" : "#44FFFFFF", "#" + rgb);
        var bottom = "#" + rgb;
        string Tint(string color, int opacity)
        {
            while (opacity < 255)
            {
                var tint = $"#{opacity:X2}" + color[^6..];
                if (acrylic) return tint;
                var worst = Over(tint, dark ? "#FFFFFF" : "#000000");
                if (Contrast(worst, palette.Text) >= 4.5 && Contrast(worst, palette.Text2) >= 4.5 &&
                    Contrast(worst, palette.Accent) >= 4.5) return tint;
                opacity += 3;
            }
            return color;
        }
        return (Tint(top, acrylic ? 108 : 178), Tint(bottom, acrylic ? 157 : 208));
    }

    private static (double A, double R, double G, double B) Parse(string c)
    {
        var hex = c.TrimStart('#');
        if (hex.Length == 6) hex = "FF" + hex;
        int Part(int i) => int.Parse(hex.AsSpan(i * 2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
        return (Part(0) / 255.0, Part(1), Part(2), Part(3));
    }

    /// <summary>Cor resultante de uma cor translúcida sobre o fundo.</summary>
    public static string Over(string color, string behind)
    {
        var (a, r, g, b) = Parse(color);
        var (_, br, bg, bb) = Parse(behind);
        return $"#{(int)Math.Round(r * a + br * (1 - a)):X2}{(int)Math.Round(g * a + bg * (1 - a)):X2}{(int)Math.Round(b * a + bb * (1 - a)):X2}";
    }

    public static double Contrast(string a, string b)
    {
        static double Lum(string c)
        {
            var (_, r, g, bl) = Parse(c);
            static double Lin(double v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.Pow((v + 0.055) / 1.055, 2.4); }
            return 0.2126 * Lin(r) + 0.7152 * Lin(g) + 0.0722 * Lin(bl);
        }
        var (x, y) = (Lum(a), Lum(b));
        return (Math.Max(x, y) + 0.05) / (Math.Min(x, y) + 0.05);
    }
}
