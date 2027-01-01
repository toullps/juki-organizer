using System.Windows;
using System.Windows.Media;
using Lume.Core;

namespace Lume.Desktop.Widgets;

/// <summary>Números em pontos, no desenho próprio do Lume.</summary>
public sealed class DotText : FrameworkElement
{
    public static readonly DependencyProperty TextProperty = DependencyProperty.Register(nameof(Text), typeof(string), typeof(DotText),
        new FrameworkPropertyMetadata("", FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));
    public static readonly DependencyProperty InkProperty = DependencyProperty.Register(nameof(Ink), typeof(Brush), typeof(DotText),
        new FrameworkPropertyMetadata(Brushes.White, FrameworkPropertyMetadataOptions.AffectsRender));
    public string Text { get => (string)GetValue(TextProperty); set => SetValue(TextProperty, value); }
    public Brush Ink { get => (Brush)GetValue(InkProperty); set => SetValue(InkProperty, value); }
    private double _cell = 7;
    public double Cell { get => _cell; set { _cell = value; InvalidateMeasure(); InvalidateVisual(); } }

    public DotText() : this(5) { }
    public DotText(double cell)
    {
        Cell = cell;
        SetResourceReference(InkProperty, "TextBrush");
    }

    protected override Size MeasureOverride(Size availableSize) => new(DotFont.Layout(Text).Width * Cell, 7 * Cell);

    protected override void OnRender(DrawingContext dc)
    {
        var radius = Cell * 0.4;
        foreach (var (x, y) in DotFont.Layout(Text).Dots)
            dc.DrawEllipse(Ink, null, new Point((x + 0.5) * Cell, (y + 0.5) * Cell), radius, radius);
    }
}
