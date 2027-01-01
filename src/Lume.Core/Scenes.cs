namespace Lume.Core;

/// <summary>Um visual de um clique: papel de parede próprio, cores e efeito.</summary>
public sealed record Scene(string Id, string Name, string Look, string ThemeMode, string Effect, string SkyTop, string SkyBottom, string Land, string Light);

public static class Scenes
{
    public static readonly IReadOnlyList<Scene> All =
    [
        new("rua", "Rua na chuva", "meianoite", "escuro", "chuva", "#070B1E", "#2B2350", "#0B0F22", "#FFC98A"),
        new("serra", "Serra nevada", "ceu", "escuro", "neve", "#16223F", "#8AA4C6", "#E8EFF8", "#F4F7FF"),
        new("bosque", "Bosque rubro", "rosa", "escuro", "vagalumes", "#22070F", "#8E2F31", "#16060A", "#FFD27A"),
        new("lago", "Lago à noite", "lago", "escuro", "estrelas", "#050E1A", "#24506B", "#081522", "#FFE9C7"),
        new("manha", "Manhã clara", "rosa", "claro", "nenhum", "#BFD9F2", "#FBE0D6", "#C7B4D6", "#FFF6DF"),
    ];

    public static readonly IReadOnlyList<(string Id, string Name)> Effects =
        [("nenhum", "Parado"), ("chuva", "Chuva"), ("neve", "Neve"), ("vagalumes", "Vagalumes"), ("estrelas", "Estrelas")];

    public static Scene? Find(string? id) => All.FirstOrDefault(s => s.Id == id);
    public static Scene Next(string? id)
    {
        var index = All.ToList().FindIndex(s => s.Id == id);
        return All[(index + 1) % All.Count];
    }
}
