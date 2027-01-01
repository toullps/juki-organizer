using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Lume.Desktop.Interop;

namespace Lume.Desktop.Views;

/// <summary>
/// Chuva, neve e afins por cima do papel de parede. Não recebe cliques e só anima com a área de trabalho em foco,
/// para não gastar o computador enquanto a pessoa usa outros programas.
/// </summary>
internal sealed class EffectsWindow : Window
{
    private sealed class Surface : FrameworkElement
    {
        private struct Particle { public double X, Y, Speed, Size, Phase; }
        private readonly Particle[] _particles;
        private readonly Random _random = new();
        private readonly string _effect;
        private double _time;
        private static readonly Brush Snow = Frozen(0xD0, 0xF4, 0xF8, 0xFF), Glow = Frozen(0x40, 0xFF, 0xE0, 0x8A), Core = Frozen(0xE6, 0xFF, 0xEC, 0xA8), Star = Frozen(0xFF, 0xFF, 0xF6, 0xE0);
        private static readonly Pen Rain = FrozenPen(Frozen(0x70, 0xB8, 0xCC, 0xFF), 1.2), Trail = FrozenPen(Frozen(0x90, 0xFF, 0xF2, 0xD0), 1.6);

        private static Brush Frozen(byte a, byte r, byte g, byte b) { var brush = new SolidColorBrush(Color.FromArgb(a, r, g, b)); brush.Freeze(); return brush; }
        private static Pen FrozenPen(Brush brush, double width) { var pen = new Pen(brush, width); pen.Freeze(); return pen; }

        public Surface(string effect, Size size)
        {
            _effect = effect;
            var count = effect switch { "chuva" => 140, "neve" => 90, "vagalumes" => 28, _ => 46 };
            _particles = new Particle[count];
            for (var i = 0; i < count; i++)
                _particles[i] = new Particle { X = _random.NextDouble() * size.Width, Y = _random.NextDouble() * size.Height, Speed = .6 + _random.NextDouble(), Size = 1 + _random.NextDouble() * 2, Phase = _random.NextDouble() * 6.28 };
        }

        public void Step(double seconds)
        {
            _time += seconds;
            double w = Math.Max(1, ActualWidth), h = Math.Max(1, ActualHeight);
            for (var i = 0; i < _particles.Length; i++)
            {
                ref var p = ref _particles[i];
                if (_effect == "chuva") { p.Y += 620 * p.Speed * seconds; p.X -= 90 * seconds; }
                else if (_effect == "neve") { p.Y += 38 * p.Speed * seconds; p.X += Math.Sin(_time + p.Phase) * 12 * seconds; }
                else if (_effect == "vagalumes") { p.X += Math.Cos(_time * .4 * p.Speed + p.Phase) * 16 * seconds; p.Y += Math.Sin(_time * .5 + p.Phase) * 12 * seconds; }
                if (p.Y > h) { p.Y = -12; p.X = _random.NextDouble() * w; }
                if (p.X < 0) p.X += w;
                if (p.X > w) p.X -= w;
            }
            InvalidateVisual();
        }

        protected override void OnRender(DrawingContext dc)
        {
            foreach (var p in _particles)
            {
                var at = new Point(p.X, p.Y);
                if (_effect == "chuva") dc.DrawLine(Rain, at, new Point(p.X - 3, p.Y + 13 * p.Speed));
                else if (_effect == "neve") dc.DrawEllipse(Snow, null, at, p.Size, p.Size);
                else
                {
                    var pulse = .5 + .5 * Math.Sin(_time * (1 + p.Speed) + p.Phase);
                    if (_effect == "vagalumes")
                    {
                        dc.PushOpacity(pulse);
                        dc.DrawEllipse(Glow, null, at, p.Size * 4, p.Size * 4);
                        dc.DrawEllipse(Core, null, at, p.Size, p.Size);
                    }
                    else
                    {
                        dc.PushOpacity(.25 + .75 * pulse);
                        dc.DrawEllipse(Star, null, new Point(p.X, p.Y * .55), p.Size * .6, p.Size * .6);
                    }
                    dc.Pop();
                }
            }
            if (_effect == "estrelas" && _time % 7 is var shot and < .9)
            {
                var seed = (int)(_time / 7) * 733 % 1000 / 1000d;
                var head = new Point(ActualWidth * (.2 + .6 * seed) + shot * 380, ActualHeight * (.08 + .2 * seed) + shot * 150);
                dc.DrawLine(Trail, head, new Point(head.X - 60, head.Y - 24));
            }
        }
    }

    private readonly DispatcherTimer _frame = new() { Interval = TimeSpan.FromMilliseconds(50) };
    private readonly Surface _surface;

    public EffectsWindow(string effect)
    {
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ResizeMode = ResizeMode.NoResize;
        ShowInTaskbar = false;
        ShowActivated = false;
        IsHitTestVisible = false;
        Left = Top = 0;
        Width = SystemParameters.PrimaryScreenWidth;
        Height = SystemParameters.PrimaryScreenHeight;
        Content = _surface = new Surface(effect, new Size(Width, Height));
        _frame.Tick += (_, _) => _surface.Step(.05);
        Closed += (_, _) => _frame.Stop();
    }

    /// <summary>Liga ou para a animação; parada, a janela some.</summary>
    public void Run(bool on)
    {
        if (on == _frame.IsEnabled && on == IsVisible) return;
        if (on) { Show(); _frame.Start(); }
        else { _frame.Stop(); Hide(); }
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        var handle = new WindowInteropHelper(this).Handle;
        const long transparent = 0x20, noActivate = 0x08000000;
        var style = (long)Native.GetWindowLongPtr(handle, Native.GWL_EXSTYLE) | Native.WS_EX_TOOLWINDOW | transparent | noActivate;
        Native.SetWindowLongPtr(handle, Native.GWL_EXSTYLE, new IntPtr(style));
        HwndSource.FromHwnd(handle)!.AddHook(Stay);
        Native.SetWindowPos(handle, Native.HWND_BOTTOM, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
    }

    private static IntPtr Stay(IntPtr hwnd, int msg, IntPtr w, IntPtr l, ref bool handled)
    {
        if (msg != Native.WM_WINDOWPOSCHANGING) return 0;
        var pos = Marshal.PtrToStructure<Native.WINDOWPOS>(l);
        if ((pos.Flags & Native.SWP_NOZORDER) != 0) return 0;
        if (Native.JustAboveDesktop(hwnd) is { } after) pos.InsertAfter = after;
        else pos.Flags |= Native.SWP_NOZORDER;
        Marshal.StructureToPtr(pos, l, false);
        return 0;
    }
}
