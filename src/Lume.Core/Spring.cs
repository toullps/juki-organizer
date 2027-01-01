namespace Lume.Core;

/// <summary>
/// Mola amortecida. Mudar o destino no meio do caminho preserva posição e velocidade, sem saltos.
/// Com rebote passa cerca de 3,5% do ponto uma vez; sem rebote chega sem passar.
/// </summary>
public struct Spring(double value)
{
    private const double Omega = 23, Bouncy = 0.73;

    public double Value = value;
    public double Velocity;
    public double Target = value;

    /// <summary>Avança dt segundos. Devolve true quando parou no destino.</summary>
    public bool Step(double dt, bool bouncy)
    {
        var zeta = bouncy ? Bouncy : 1;
        for (var left = Math.Min(dt, 0.1); left > 0; left -= 0.002)
        {
            var h = Math.Min(left, 0.002);
            Velocity += (Omega * Omega * (Target - Value) - 2 * zeta * Omega * Velocity) * h;
            Value += Velocity * h;
        }
        if (Math.Abs(Target - Value) > 0.002 || Math.Abs(Velocity) > 0.03) return false;
        (Value, Velocity) = (Target, 0);
        return true;
    }

    /// <summary>A mesma curva como função de 0..1, para animações com duração fixa (cerca de 320 ms).</summary>
    public static double Progress(double x)
    {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        var t = x * 0.32;
        var wd = Omega * Math.Sqrt(1 - Bouncy * Bouncy);
        return 1 - Math.Exp(-Bouncy * Omega * t) * (Math.Cos(wd * t) + Bouncy * Omega / wd * Math.Sin(wd * t));
    }
}
