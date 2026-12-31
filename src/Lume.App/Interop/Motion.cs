using System.Runtime.CompilerServices;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace Lume.Desktop.Interop;

/// <summary>Entradas e saídas suaves. Respeita "reduzir movimento" do app e do Windows.</summary>
public static class Motion
{
    public static bool UserReduced { get; set; }
    public static bool Reduced => UserReduced || !SystemParameters.ClientAreaAnimation;

    private sealed class Token { public int Value; }
    private static readonly ConditionalWeakTable<FrameworkElement, Token> Tokens = [];

    private static (ScaleTransform Scale, TranslateTransform Move) Transforms(FrameworkElement el)
    {
        if (el.RenderTransform is TransformGroup { Children: [ScaleTransform s, TranslateTransform t] } g && !g.IsFrozen) return (s, t);
        var scale = new ScaleTransform(1, 1);
        var move = new TranslateTransform();
        el.RenderTransform = new TransformGroup { Children = { scale, move } };
        el.RenderTransformOrigin = new Point(0.5, 0.5);
        return (scale, move);
    }

    private static DoubleAnimation To(double? from, double to, int ms) => new()
    {
        From = from, To = to, Duration = TimeSpan.FromMilliseconds(ms),
        EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut },
    };

    private static void Reset(FrameworkElement el)
    {
        var (s, t) = Transforms(el);
        el.BeginAnimation(UIElement.OpacityProperty, null);
        el.Opacity = 1;
        s.BeginAnimation(ScaleTransform.ScaleXProperty, null);
        s.BeginAnimation(ScaleTransform.ScaleYProperty, null);
        t.BeginAnimation(TranslateTransform.YProperty, null);
    }

    public static void Appear(FrameworkElement el, double fromY = 10)
    {
        Tokens.GetOrCreateValue(el).Value++;
        if (Reduced) { Reset(el); return; }
        var (s, t) = Transforms(el);
        el.BeginAnimation(UIElement.OpacityProperty, To(0, 1, 200));
        s.BeginAnimation(ScaleTransform.ScaleXProperty, To(0.96, 1, 240));
        s.BeginAnimation(ScaleTransform.ScaleYProperty, To(0.96, 1, 240));
        t.BeginAnimation(TranslateTransform.YProperty, To(fromY, 0, 240));
    }

    public static void Vanish(FrameworkElement el, Action done, double toY = 8)
    {
        var token = Tokens.GetOrCreateValue(el);
        var mine = ++token.Value;
        if (Reduced) { done(); return; }
        var (s, t) = Transforms(el);
        var fade = To(null, 0, 150);
        fade.Completed += (_, _) =>
        {
            if (token.Value != mine) return; // reapareceu antes de terminar
            done();
            Reset(el);
        };
        s.BeginAnimation(ScaleTransform.ScaleXProperty, To(null, 0.97, 150));
        s.BeginAnimation(ScaleTransform.ScaleYProperty, To(null, 0.97, 150));
        t.BeginAnimation(TranslateTransform.YProperty, To(null, toY, 150));
        el.BeginAnimation(UIElement.OpacityProperty, fade);
    }
}
