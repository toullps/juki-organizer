namespace Lume.Core;

public enum BarAction { Restore, Start, Monitor, Rehide }

public static class TaskbarPolicy
{
    // A primeira ocultação requer uma dock visível. Suspender para tela cheia
    // não encerra uma sessão já iniciada. Ocultar pelo painel sempre encerra.
    public static BarAction Decide(bool enabled, bool requested, bool visible, bool monitoring,
        bool guarded, bool barVisible, bool trayRequested = false)
    {
        if (!enabled || !requested || (!visible && !monitoring)) return BarAction.Restore;
        if (!monitoring || !guarded) return BarAction.Start;
        return barVisible && !trayRequested ? BarAction.Rehide : BarAction.Monitor;
    }
}
