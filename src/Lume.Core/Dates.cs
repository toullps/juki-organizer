using System.Globalization;

namespace Lume.Core;

public static class Dates
{
    public static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");
    public static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static DateOnly? Parse(string? s) =>
        DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
    public static string Long(DateOnly d) => d.ToString("dddd, d 'de' MMMM", PtBr);
    public static string Short(DateOnly d) => d.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
    public static string Relative(DateOnly d, DateOnly today) => (d.DayNumber - today.DayNumber) switch
    {
        0 => "hoje", 1 => "amanhã", -1 => "ontem", _ => Short(d),
    };
}
