using System.Runtime.CompilerServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace Lume.Desktop.Interop;

/// <summary>Entradas e saídas suaves. Respeita "reduzir movimento" do app e do Windows.</summary>
public static class Motion
{
    public static bool UserReduced { get; set; }
    public static bool Reduced => UserReduced || !SystemParameters.ClientAreaAnimation;
    public static bool Bouncy { get; set; } = true;

    /// <summary>A mola do núcleo como curva de animação.</summary>
    private sealed class SpringEase : EasingFunctionBase
    {
        public SpringEase() => EasingMode = EasingMode.EaseIn;
        protected override double EaseInCore(double t) => Lume.Core.Spring.Progress(t);
        protected override Freezable CreateInstanceCore() => new SpringEase();
    }

    private static IEasingFunction Ease() => Bouncy ? new SpringEase() : new CubicEase { EasingMode = EasingMode.EaseOut };

    private static DoubleAnimation Springy(double? from, double to, int ms = 320) => new()
    {
        From = from, To = to, Duration = TimeSpan.FromMilliseconds(ms), EasingFunction = Ease(),
    };

    public static readonly DependencyProperty PressProperty =
        DependencyProperty.RegisterAttached("Press", typeof(bool), typeof(Motion), new PropertyMetadata(false, OnPress));
    public static bool GetPress(DependencyObject o) => (bool)o.GetValue(PressProperty);
    public static void SetPress(DependencyObject o, bool value) => o.SetValue(PressProperty, value);

    /// <summary>Compressão curta no clique. Só a aparência encolhe; a área clicável fica igual e o clique não atrasa.</summary>
    private static void OnPress(DependencyObject o, DependencyPropertyChangedEventArgs e)
    {
        if (o is not Button b || e.NewValue is not true) return;
        void Press(bool down)
        {
            if (b.Template?.FindName("root", b) is not FrameworkElement { } root) return;
            if (root.RenderTransform is not ScaleTransform s || s.IsFrozen) root.RenderTransform = s = new ScaleTransform(1, 1);
            var to = down && !Reduced ? 0.97 : 1;
            if (Reduced) { s.BeginAnimation(ScaleTransform.ScaleXProperty, null); s.BeginAnimation(ScaleTransform.ScaleYProperty, null); return; }
            var a = down ? To(null, to, 70) : Springy(null, to);
            s.BeginAnimation(ScaleTransform.ScaleXProperty, a);
            s.BeginAnimation(ScaleTransform.ScaleYProperty, a);
        }
        b.PreviewMouseLeftButtonDown += (_, _) => Press(true);
        b.PreviewMouseLeftButtonUp += (_, _) => Press(false);
        b.MouseLeave += (_, _) => Press(false);
        b.PreviewKeyDown += (_, k) => { if (k.Key is Key.Space or Key.Enter && !k.IsRepeat) Press(true); };
        b.PreviewKeyUp += (_, k) => { if (k.Key is Key.Space or Key.Enter) Press(false); };
        b.LostKeyboardFocus += (_, _) => Press(false);
    }

    /// <summary>
    /// A pílula vira painel (e volta): o recorte cresce a partir do formato pequeno, sem deformar o texto.
    /// Chamado no meio do caminho, continua de onde está.
    /// </summary>
    public static void Morph(FrameworkElement el, Size small, bool opening, Action done)
    {
        var token = Tokens.GetOrCreateValue(el);
        var mine = ++token.Value;
        void End() { el.Clip = null; el.BeginAnimation(UIElement.OpacityProperty, null); done(); }
        if (Reduced || el.ActualWidth <= 0) { End(); return; }

        const double r = 20;
        var big = new Rect(0, -r, el.ActualWidth, el.ActualHeight + r);
        var pill = new Rect((el.ActualWidth - small.Width) / 2, -r, small.Width, small.Height + r);
        var running = el.Clip as RectangleGeometry;
        var clip = running ?? new RectangleGeometry(opening ? pill : big, r, r);
        el.Clip = clip;
        var ms = opening ? 320 : 220;
        var shape = new RectAnimation
        {
            To = opening ? big : pill, Duration = TimeSpan.FromMilliseconds(ms),
            EasingFunction = opening ? Ease() : new CubicEase { EasingMode = EasingMode.EaseInOut },
        };
        shape.Completed += (_, _) => { if (token.Value == mine) End(); };
        clip.BeginAnimation(RectangleGeometry.RectProperty, shape);
        el.BeginAnimation(UIElement.OpacityProperty, To(running is null && opening ? 0.4 : null, opening ? 1 : 0.6, ms));
    }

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
        s.BeginAnimation(ScaleTransform.ScaleXProperty, Springy(0.94, 1));
        s.BeginAnimation(ScaleTransform.ScaleYProperty, Springy(0.94, 1));
        t.BeginAnimation(TranslateTransform.YProperty, Springy(fromY, 0));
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
