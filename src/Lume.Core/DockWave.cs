namespace Lume.Core;

/// <summary>A "onda" do dock: o ícone sob o ponteiro cresce e os vizinhos acompanham.</summary>
public static class DockWave
{
    public static double Scale(double distance, double radius, double max)
    {
        distance = Math.Abs(distance);
        if (distance >= radius) return 1;
        var c = Math.Cos(distance / radius * Math.PI / 2);
        return 1 + (max - 1) * c * c;
    }

    /// <summary>Deslocamento de cada item para não se sobreporem, mantendo parado o que está sob o ponteiro.</summary>
    public static double[] Offsets(IReadOnlyList<double> widths, IReadOnlyList<double> scales, double pointer)
    {
        var result = new double[widths.Count];
        double left = 0, before = 0, anchor = 0;
        for (var i = 0; i < widths.Count; i++)
        {
            var extra = widths[i] * (scales[i] - 1);
            result[i] = before + extra / 2;
            if (widths[i] > 0) anchor += extra * Math.Clamp((pointer - left) / widths[i], 0, 1);
            before += extra;
            left += widths[i];
        }
        for (var i = 0; i < result.Length; i++) result[i] -= anchor;
        return result;
    }
}
