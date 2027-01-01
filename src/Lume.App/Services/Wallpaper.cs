using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Lume.Core;
using Lume.Desktop.Interop;

namespace Lume.Desktop.Services;

/// <summary>Desenha os papéis de parede do Lume e aplica só quando a pessoa pede.</summary>
internal static class Wallpaper
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SystemParametersInfoW")]
    private static extern bool Set(uint action, uint param, string value, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SystemParametersInfoW")]
    private static extern bool Get(uint action, uint param, StringBuilder value, uint flags);

    public static string Current()
    {
        var path = new StringBuilder(520);
        return Get(0x73, (uint)path.Capacity, path, 0) ? path.ToString() : "";
    }

    public static bool Apply(string path) => Set(0x14, 0, path, 3);

    public static string Render(Scene scene, string dataFolder)
    {
        var screen = Native.Monitors(true).FirstOrDefault(m => m.Primary)?.Work;
        int width = (int)(screen?.W ?? 1920), height = (int)(screen?.H ?? 1080);
        var folder = Path.Combine(dataFolder, "papeis");
        Directory.CreateDirectory(folder);
        var file = Path.Combine(folder, $"{scene.Id}-{width}x{height}.png");
        var bitmap = new RenderTargetBitmap(width, height, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(Draw(scene, width, height));
        var png = new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(bitmap));
        using var stream = File.Create(file);
        png.Save(stream);
        return file;
    }

    private static Color Hex(string value, byte alpha = 255)
    {
        var color = (Color)ColorConverter.ConvertFromString(value);
        color.A = alpha;
        return color;
    }

    public static DrawingVisual Draw(Scene scene, double w, double h)
    {
        var random = new Random(scene.Id.Length * 977); // o mesmo desenho toda vez
        var visual = new DrawingVisual();
        using var dc = visual.RenderOpen();
        dc.DrawRectangle(new LinearGradientBrush(Hex(scene.SkyTop), Hex(scene.SkyBottom), 90), null, new Rect(0, 0, w, h));
        var light = new SolidColorBrush(Hex(scene.Light));
        var land = new SolidColorBrush(Hex(scene.Land));
        var moon = new Point(w * .72, h * .2);
        dc.DrawEllipse(new RadialGradientBrush(Hex(scene.Light, 110), Hex(scene.Light, 0)), null, moon, h * .2, h * .2);
        dc.DrawEllipse(light, null, moon, h * .045, h * .045);
        if (scene.ThemeMode == "escuro")
            for (var i = 0; i < 170; i++)
            {
                var size = .5 + random.NextDouble() * 1.4;
                dc.PushOpacity(.25 + random.NextDouble() * .6);
                dc.DrawEllipse(Brushes.White, null, new Point(random.NextDouble() * w, random.NextDouble() * h * .6), size, size);
                dc.Pop();
            }

        void Ridge(double level, double rough, int points, Brush brush)
        {
            var geometry = new StreamGeometry();
            using (var c = geometry.Open())
            {
                c.BeginFigure(new Point(0, h), true, true);
                for (var i = 0; i <= points; i++)
                    c.LineTo(new Point(w * i / points, h * (level + (random.NextDouble() - .5) * rough)), true, false);
                c.LineTo(new Point(w, h), true, false);
            }
            dc.DrawGeometry(brush, null, geometry);
        }

        if (scene.Id == "rua")
        {
            for (var x = 0d; x < w;)
            {
                var wide = w * (.04 + random.NextDouble() * .06);
                var top = h * (.45 + random.NextDouble() * .28);
                dc.DrawRectangle(land, null, new Rect(x, top, wide, h - top));
                for (var wy = top + 14; wy < h * .86; wy += 26)
                    for (var wx = x + 10; wx < x + wide - 12; wx += 20)
                        if (random.Next(5) == 0) dc.DrawRectangle(light, null, new Rect(wx, wy, 7, 11));
                x += wide + 3;
            }
            dc.DrawRectangle(new LinearGradientBrush(Hex(scene.Light, 60), Hex(scene.Land), 90), null, new Rect(0, h * .87, w, h * .13));
        }
        else if (scene.Id == "bosque")
        {
            Ridge(.68, .08, 14, new SolidColorBrush(Hex(scene.Land, 140)));
            for (var i = 0; i < 90; i++)
            {
                double x = random.NextDouble() * w, tall = h * (.1 + random.NextDouble() * .22), y = h * (.86 + random.NextDouble() * .14);
                var pine = new StreamGeometry();
                using (var c = pine.Open())
                {
                    c.BeginFigure(new Point(x, y - tall), true, true);
                    c.LineTo(new Point(x + tall * .22, y), true, false);
                    c.LineTo(new Point(x - tall * .22, y), true, false);
                }
                dc.DrawGeometry(land, null, pine);
            }
            Ridge(.93, .03, 20, land);
        }
        else if (scene.Id == "serra")
        {
            Ridge(.56, .3, 9, new SolidColorBrush(Hex(scene.Land, 120)));
            Ridge(.72, .2, 12, new SolidColorBrush(Hex(scene.Land, 200)));
            Ridge(.87, .07, 16, land);
        }
        else
        {
            Ridge(.62, .1, 10, new SolidColorBrush(Hex(scene.Land, 120)));
            Ridge(.72, .07, 13, new SolidColorBrush(Hex(scene.Land, 190)));
            if (scene.Id == "lago")
            {
                dc.DrawRectangle(new LinearGradientBrush(Hex(scene.SkyBottom), Hex(scene.Land), 90), null, new Rect(0, h * .77, w, h * .23));
                for (var i = 0; i < 40; i++)
                {
                    var wide = w * .004 + random.NextDouble() * w * .02 * (1 - i / 60d);
                    dc.PushOpacity(.55 - i / 90d);
                    dc.DrawRectangle(light, null, new Rect(moon.X - wide / 2 + (random.NextDouble() - .5) * 60, h * .775 + i * h * .005, wide, 1.6));
                    dc.Pop();
                }
            }
            else Ridge(.86, .06, 14, land);
        }
        return visual;
    }
}
