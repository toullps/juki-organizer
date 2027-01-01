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
    private static bool _userReduced;
    public static bool UserReduced
    {
        get => _userReduced;
        set { _userReduced = value; FinishIfReduced(); }
    }

    private static readonly Dictionary<object, Action> Active = new();
    internal static bool IsMoving(FrameworkElement element) => Active.ContainsKey(element);
    private static void GlassChanged(FrameworkElement element) =>
        (Window.GetWindow(element) as DesktopWindow)?.RefreshGlass();
    public static void FinishIfReduced()
    {
        if (!Reduced) return;
        foreach (var finish in Active.Values.ToArray()) finish();
    }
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
            Active.Remove(b);
            if (Reduced) { s.BeginAnimation(ScaleTransform.ScaleXProperty, null); s.BeginAnimation(ScaleTransform.ScaleYProperty, null); return; }
            var a = down ? To(s.ScaleX, to, 70) : Springy(s.ScaleX, to);
            Action release = () => Press(false);
            Active[b] = release;
            if (!down) a.Completed += (_, _) => { if (ReferenceEquals(Active.GetValueOrDefault(b), release)) Active.Remove(b); };
            s.BeginAnimation(ScaleTransform.ScaleXProperty, a);
            s.BeginAnimation(ScaleTransform.ScaleYProperty, a);
        }
        b.PreviewMouseLeftButtonDown += (_, _) => Press(true);
        b.PreviewMouseLeftButtonUp += (_, _) => Press(false);
        b.LostMouseCapture += (_, _) => Press(false);
        b.Unloaded += (_, _) => Active.Remove(b);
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
        void End()
        {
            if (token.Value != mine) return;
            token.Value++;
            Active.Remove(el);
            el.Clip = null;
            el.BeginAnimation(UIElement.OpacityProperty, null);
            done();
            GlassChanged(el);
        }
        Active[el] = End;
        GlassChanged(el);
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
            From = clip.Rect, To = opening ? big : pill, Duration = TimeSpan.FromMilliseconds(ms),
            EasingFunction = opening ? Ease() : new CubicEase { EasingMode = EasingMode.EaseInOut },
        };
        shape.Completed += (_, _) => { if (token.Value == mine) End(); };
        clip.BeginAnimation(RectangleGeometry.RectProperty, shape);
        el.BeginAnimation(UIElement.OpacityProperty, To(running is null && opening ? 0.4 : el.Opacity, opening ? 1 : 0.6, ms));
    }

    public static void Resize(FrameworkElement element, double from, double to)
    {
        var token = Tokens.GetOrCreateValue(element);
        var mine = ++token.Value;
        void Finish()
        {
            if (token.Value != mine) return;
            Active.Remove(element);
            element.BeginAnimation(FrameworkElement.HeightProperty, null);
        }
        if (Reduced || Math.Abs(to - from) < 1 || to <= 0) { Finish(); return; }
        // A altura base volta a Auto para que avisos e tarefas possam mudar de tamanho.
        var change = to > from ? Springy(from, to, 280) : To(from, to, 190);
        Active[element] = Finish;
        change.Completed += (_, _) => Finish();
        element.BeginAnimation(FrameworkElement.HeightProperty, change);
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
        GlassChanged(el);
    }

    public static void Appear(FrameworkElement el, double fromY = 10)
    {
        var token = Tokens.GetOrCreateValue(el);
        var mine = ++token.Value;
        var resume = Active.Remove(el);
        if (Reduced) { Reset(el); return; }
        var (s, t) = Transforms(el);
        void Finish()
        {
            if (mine != token.Value) return;
            Active.Remove(el);
            Reset(el);
        }
        Active[el] = Finish;
        GlassChanged(el);
        var slide = Springy(resume ? t.Y : fromY, 0);
        slide.Completed += (_, _) => Finish();
        el.BeginAnimation(UIElement.OpacityProperty, To(resume ? el.Opacity : 0, 1, 200));
        s.BeginAnimation(ScaleTransform.ScaleXProperty, Springy(resume ? s.ScaleX : 0.94, 1));
        s.BeginAnimation(ScaleTransform.ScaleYProperty, Springy(resume ? s.ScaleY : 0.94, 1));
        t.BeginAnimation(TranslateTransform.YProperty, slide);
    }

    public static void Vanish(FrameworkElement el, Action done, double toY = 8)
    {
        var token = Tokens.GetOrCreateValue(el);
        var mine = ++token.Value;
        void Finish()
        {
            if (token.Value != mine) return;
            token.Value++;
            Active.Remove(el);
            done();
            if (token.Value == mine + 1) Reset(el);
        }
        if (Reduced) { Finish(); return; }
        Active[el] = Finish;
        GlassChanged(el);
        var (s, t) = Transforms(el);
        var fade = To(el.Opacity, 0, 150);
        fade.Completed += (_, _) => Finish();
        s.BeginAnimation(ScaleTransform.ScaleXProperty, To(null, 0.97, 150));
        s.BeginAnimation(ScaleTransform.ScaleYProperty, To(null, 0.97, 150));
        t.BeginAnimation(TranslateTransform.YProperty, To(null, toY, 150));
        el.BeginAnimation(UIElement.OpacityProperty, fade);
    }
}
