using System.Globalization;

namespace Lume.Core;

public static class DockPanels
{
    // Priorizar o começo do nome e respeitar a ordem dos favoritos entre empates.
    public static IEnumerable<T> Find<T>(IEnumerable<T> items, Func<T, string> name, string query)
    {
        var terms = query.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (terms.Length == 0) return items;

        int Rank(T item)
        {
            var title = name(item);
            var start = int.MaxValue;
            foreach (var term in terms)
            {
                var position = CultureInfo.InvariantCulture.CompareInfo.IndexOf(title, term,
                    CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace);
                if (position < 0) return -1;
                start = Math.Min(position, start);
            }
            return start;
        }
        return items.Select(item => (item, score: Rank(item))).Where(pair => pair.score >= 0)
            .OrderBy(pair => pair.score).Select(pair => pair.item);
    }

    // Medidas físicas do monitor e da janela, inclusive em telas à esquerda do principal.
    public static Box Place(Box area, Box dock, double width, double height, double gap)
    {
        var x = dock.X + (dock.W - width) / 2;
        var y = dock.Y - gap - height;
        if (y < area.Y && dock.Bottom + gap + height <= area.Bottom) y = dock.Bottom + gap;
        return new(Math.Clamp(x, area.X, Math.Max(area.X, area.Right - width)),
            Math.Clamp(y, area.Y, Math.Max(area.Y, area.Bottom - height)), width, height);
    }
}
