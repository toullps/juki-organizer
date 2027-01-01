namespace Lume.Core;

/// <summary>O menu do sistema permanece disponível mesmo na menor largura.</summary>
public readonly record struct DockLayout(bool Expanded, bool Status, int Capacity, int Minimized)
{
    public static DockLayout Fit(double available, double icon, bool showSystem, int apps, int minimized)
    {
        // Quatro ícones fixos, quatro divisores, sombra e a folga da onda.
        var slot = icon + 10;
        var free = available - 4 * slot - 44 - 20 - 2 * Math.Ceiling(slot * .8);
        var expanded = showSystem && free >= 316 + 2 * slot;
        var status = expanded && free >= 316 + 4 * slot;
        // Bandeja, som, data/hora, canto. Pesquisa e tarefas podem ir para o menu.
        var tools = 26 + 29 + 79 + 16 + (expanded ? 68 : 0) + (status ? 98 : 0);
        var room = Math.Max(0, (int)Math.Floor((free - tools) / slot));
        var mini = Math.Min(minimized, room / 3);
        if (apps > room - mini) room--; // reservar Mais apps
        return new(expanded, status, Math.Max(0, room - mini), mini);
    }

    public static string Battery(float charge, bool present, bool pluggedIn) =>
        !present || charge is < 0 or > 1 || !float.IsFinite(charge) ? "" :
        (pluggedIn ? "⚡" : "") + Math.Round(charge * 100) + "%";
}
