namespace Lume.Core;

/// <summary>Nome provisório e identificadores. Troque aqui para renomear o app.</summary>
public static class Branding
{
    public const string AppName = "Lume";
    public const string FullName = "Lume Desktop";
    public const string DataFolder = "LumeDesktop";

    // Juki Organizer: URL e chave "publishable" são públicas (a mesma do site);
    // quem protege os dados é o login + RLS do Supabase.
    public const string JukiUrl = "https://vkhtrbhcpfaqksbtpgck.supabase.co";
    public const string JukiKey = "sb_publishable_OZTM4ORZVh4mNNADKJMoiA_k4xYlL7X";
    public const string JukiSite = "https://juki-organizer.pages.dev";
    public const int JukiDataVersion = 1;
}
