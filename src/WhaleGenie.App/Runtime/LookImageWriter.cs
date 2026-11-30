using System;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Runtime;

/// <summary>
/// Draws one look's marks onto a copy of its frame for saving. The viewer draws on a canvas; this is
/// the same picture at native size for the file the person keeps.
/// </summary>
internal static class LookImageWriter
{
    public static ImageFrame Marked(StepLook look)
    {
        var frame = look.Frame;
        var pixels = (byte[])frame.Bgra.Clone();
        foreach (var box in look.Boxes)
        {
            var role = box.Role;
            var colour = role switch
            {
                LookRole.Hit => (byte)0x5F, // B
                LookRole.Candidate => 0x00, // B
                LookRole.Target => 0x30, // B
                _ => 0x86, // B
            };
            var green = role switch
            {
                LookRole.Hit => (byte)0xBF,
                LookRole.Candidate => 0xD4,
                LookRole.Target => 0x3B,
                _ => 0x88,
            };
            var red = role switch
            {
                LookRole.Hit => (byte)0x3F,
                LookRole.Candidate => 0xFF,
                LookRole.Target => 0xFF,
                _ => 0x8A,
            };

            var left = box.Match.Location.X - look.Origin.X;
            var top = box.Match.Location.Y - look.Origin.Y;
            var right = left + box.Match.Size.Width;
            var bottom = top + box.Match.Size.Height;
            if (role == LookRole.Target)
            {
                Cross(pixels, frame.Width, frame.Height, left, top, colour, green, red);
            }
            else
            {
                Rectangle(pixels, frame.Width, frame.Height, left, top, right, bottom,
                    colour, green, red);
            }
        }

        return frame with { Bgra = pixels };
    }

    private static void Rectangle(byte[] pixels, int width, int height, int left, int top,
        int right, int bottom, int blue, int green, int red)
    {
        var x0 = Math.Clamp(left, 0, Math.Max(0, width - 1));
        var y0 = Math.Clamp(top, 0, Math.Max(0, height - 1));
        var x1 = Math.Clamp(right - 1, x0, Math.Max(0, width - 1));
        var y1 = Math.Clamp(bottom - 1, y0, Math.Max(0, height - 1));
        for (var x = x0; x <= x1; x++)
        {
            Dot(pixels, width, height, x, y0, blue, green, red);
            Dot(pixels, width, height, x, y1, blue, green, red);
        }

        for (var y = y0; y <= y1; y++)
        {
            Dot(pixels, width, height, x0, y, blue, green, red);
            Dot(pixels, width, height, x1, y, blue, green, red);
        }
    }

    private static void Cross(byte[] pixels, int width, int height, int x, int y,
        int blue, int green, int red)
    {
        for (var step = -7; step <= 7; step++)
        {
            Dot(pixels, width, height, x + step, y, blue, green, red);
            Dot(pixels, width, height, x, y + step, blue, green, red);
        }
    }

    private static void Dot(byte[] pixels, int width, int height, int x, int y,
        int blue, int green, int red)
    {
        if (x < 0 || y < 0 || x >= width || y >= height)
        {
            return;
        }

        var at = ((y * width) + x) * 4;
        pixels[at] = (byte)blue;
        pixels[at + 1] = (byte)green;
        pixels[at + 2] = (byte)red;
        pixels[at + 3] = 255;
    }
}
