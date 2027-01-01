namespace Lume.Core;

/// <summary>Nome provisório e identificadores. Troque aqui para renomear o app.</summary>
public static class Branding
{
    public const string AppName = "Lume";
    public const string FullName = "Lume Desktop";
    public const string DataFolder = "LumeDesktop";

    // Juki Organizer: URL e chave "publishable" são públicas (a mesma do site);
    // quem protege os dados é o login + RLS do Supabase.
    public const string JukiUrl = "https://olqblfpcouvwqsmfloea.supabase.co";
    public const string JukiKey = "sb_publishable_it38Ey928hySnEYgoINWuQ_-MKUO3bP";
    public const string JukiSite = "https://juki-organizer.pages.dev";
    public const int JukiDataVersion = 1;
}
