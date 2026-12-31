namespace Lume.Core;

/// <summary>Contagem baseada no instante de término: continua certa depois de suspender o PC.</summary>
public sealed class FocusTimer(Func<DateTime> utcNow)
{
    private DateTime _end;
    private TimeSpan _left;
    public bool Active { get; private set; }
    public bool Paused { get; private set; }
    public bool Finished { get; private set; }
    public string? TaskKey { get; private set; }
    public TimeSpan Remaining => !Active ? TimeSpan.Zero : Paused ? _left : _end > utcNow() ? _end - utcNow() : TimeSpan.Zero;

    public void Start(TimeSpan duration, string? taskKey = null) { _end = utcNow() + duration; Active = true; Paused = false; Finished = false; TaskKey = taskKey; }
    public void Pause() { if (Active && !Paused) { _left = Remaining; Paused = true; } }
    public void Resume() { if (Active && Paused) { _end = utcNow() + _left; Paused = false; } }
    public void Add(TimeSpan extra) { if (!Active) return; if (Paused) _left += extra; else _end = (_end > utcNow() ? _end : utcNow()) + extra; Finished = false; }
    public void Stop() { Active = false; Paused = false; Finished = false; TaskKey = null; }
    /// <summary>Devolve true uma única vez, quando o tempo acaba.</summary>
    public bool Tick()
    {
        if (!Active || Paused || Finished || Remaining > TimeSpan.Zero) return false;
        Finished = true;
        return true;
    }
}
