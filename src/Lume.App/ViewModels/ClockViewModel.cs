using Lume.Core;

namespace Lume.Desktop.ViewModels;

public sealed class ClockViewModel : ViewModel
{
    public string Time { get; private set; } = "";
    public string Date { get; private set; } = "";
    public void Update(AppSettings s, DateTime now)
    {
        var format = s.Use24Hours ? "HH:mm" : "h:mm";
        if (s.ShowSeconds) format += ":ss";
        Time = now.ToString(format, Dates.PtBr) + (s.Use24Hours ? "" : now.Hour < 12 ? " AM" : " PM");
        Date = Dates.Long(DateOnly.FromDateTime(now));
        RaiseAll();
    }
}
