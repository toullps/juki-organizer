using System.Windows;
using System.Windows.Controls;
using Lume.Desktop.Services;

namespace Lume.Desktop.Widgets;

/// <summary>Widget de música na área de trabalho: aparece quando há um player com faixa.</summary>
public sealed class MusicCard : Border
{
    public PlayerView Player { get; } = new();

    public MusicCard(MediaService media)
    {
        SetResourceReference(StyleProperty, "Card");
        Width = 280;
        Child = Player;
        Player.UseCardLayout();
        Player.Attach(media);
    }
}
