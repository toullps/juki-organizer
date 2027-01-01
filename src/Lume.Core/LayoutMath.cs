namespace Lume.Core;

public readonly record struct Box(double X, double Y, double W, double H)
{
    public double Right => X + W;
    public double Bottom => Y + H;
}

/// <summary>Área útil em pixels físicos e escala (1 = 96 DPI).</summary>
public sealed record MonitorArea(string Name, Box Work, double Scale, bool Primary);

public static class LayoutMath
{
    public static MonitorArea Pick(Placement p, IReadOnlyList<MonitorArea> monitors) =>
        monitors.FirstOrDefault(m => m.Name == p.Monitor) ?? monitors.FirstOrDefault(m => m.Primary) ?? monitors[0];

    /// <summary>Retângulo físico do widget, sempre dentro da área útil. Não altera a posição salva.</summary>
    public static Box Resolve(Placement p, IReadOnlyList<MonitorArea> monitors, double widthDip, double heightDip)
    {
        var m = Pick(p, monitors);
        var s = m.Scale;
        double w = widthDip * s, h = heightDip * s;
        var x = p.H switch
        {
            HAlign.Left => m.Work.X + p.X * s,
            HAlign.Right => m.Work.Right - w - p.X * s,
            _ => m.Work.X + (m.Work.W - w) / 2 + p.X * s,
        };
        var y = p.V == VAlign.Top ? m.Work.Y + p.Y * s : m.Work.Bottom - h - p.Y * s;
        x = Math.Clamp(x, m.Work.X, Math.Max(m.Work.X, m.Work.Right - w));
        y = Math.Clamp(y, m.Work.Y, Math.Max(m.Work.Y, m.Work.Bottom - h));
        return new Box(x, y, w, h);
    }

    /// <summary>Empilha widgets em colunas, a partir da direita. Devolve o recuo da direita e do topo de cada um.</summary>
    public static List<(double Right, double Top)> Columns(IReadOnlyList<(double W, double H)> sizes, double height, double margin = 56, double top = 52, double gap = 16)
    {
        var result = new List<(double, double)>();
        double right = margin, y = top, column = 0;
        foreach (var (w, h) in sizes)
        {
            if (y > top && y + h > height - 100)
            {
                right += column + gap;
                (y, column) = (top, 0);
            }
            result.Add((right, y));
            y += h + gap;
            column = Math.Max(column, w);
        }
        return result;
    }

    /// <summary>Converte um retângulo arrastado de volta para âncora + deslocamento.</summary>
    public static void Capture(Placement p, Box box, IReadOnlyList<MonitorArea> monitors)
    {
        double cx = box.X + box.W / 2, cy = box.Y + box.H / 2;
        var m = monitors.FirstOrDefault(a => cx >= a.Work.X && cx < a.Work.Right && cy >= a.Work.Y && cy < a.Work.Bottom)
                ?? Pick(p, monitors);
        var s = m.Scale;
        p.Monitor = m.Name;
        var center = m.Work.X + m.Work.W / 2;
        if (Math.Abs(cx - center) < 0.5 * s) { p.H = HAlign.Center; p.X = 0; }
        else if (cx < center) { p.H = HAlign.Left; p.X = (box.X - m.Work.X) / s; }
        else { p.H = HAlign.Right; p.X = (m.Work.Right - box.Right) / s; }
        if (cy < m.Work.Y + m.Work.H / 2) { p.V = VAlign.Top; p.Y = (box.Y - m.Work.Y) / s; }
        else { p.V = VAlign.Bottom; p.Y = (m.Work.Bottom - box.Bottom) / s; }
    }

    /// <summary>Encaixa nas bordas próximas (até 6 un.) e, se pedido, na grade de 8.</summary>
    public static Box Snap(Box box, IEnumerable<Box> others, MonitorArea m, bool grid)
    {
        var s = m.Scale;
        var t = 6 * s;
        var list = others.ToList();
        var xs = new List<double> { m.Work.X, m.Work.Right - box.W, m.Work.X + (m.Work.W - box.W) / 2 };
        var ys = new List<double> { m.Work.Y, m.Work.Bottom - box.H };
        foreach (var o in list)
        {
            xs.AddRange([o.X, o.Right - box.W, o.Right, o.X - box.W]);
            ys.AddRange([o.Y, o.Bottom - box.H, o.Bottom, o.Y - box.H]);
        }
        double Fit(double v, List<double> guides, double origin)
        {
            var best = guides.OrderBy(g => Math.Abs(g - v)).First();
            if (Math.Abs(best - v) <= t) return best;
            return grid ? origin + Math.Round((v - origin) / (8 * s)) * 8 * s : v;
        }
        return box with { X = Fit(box.X, xs, m.Work.X), Y = Fit(box.Y, ys, m.Work.Y) };
    }
}
