using System.Runtime.InteropServices;

namespace WhaleGenie.GraphicsCapture;

/// <summary>
/// Reads a block of pixels out of graphics memory one row at a time, copying only the part of each
/// row that is a pixel and dropping whatever the card padded the row with. A picture handed to the
/// engine is always four bytes to a pixel with no padding between rows, whatever the surface it came
/// from was laid out like.
/// </summary>
internal static class PixelRows
{
    /// <summary>
    /// A copy of <paramref name="height"/> rows of <paramref name="width"/> BGRA pixels, each row
    /// starting <paramref name="sourcePitch"/> bytes after the one before it. A surface whose rows
    /// are narrower than the pixels being read is a broken contract rather than a picture: reading
    /// it would walk into the next row and produce the sideways smear this reading exists to keep
    /// out, so it is refused.
    /// </summary>
    public static byte[] CopyPacked(IntPtr source, int width, int height, uint sourcePitch,
        bool sourceBottomUp = false)
    {
        if (width <= 0 || height <= 0)
        {
            throw new CaptureFailedException($"a picture of {width}x{height} has no pixels");
        }

        var tightStride = (long)width * 4;
        if (sourcePitch < tightStride)
        {
            throw new CaptureFailedException(
                $"a row of {width} pixels needs {tightStride} bytes but the surface gives {sourcePitch}");
        }

        var pixels = new byte[(long)width * height * 4];
        for (var row = 0; row < height; row++)
        {
            var from = sourceBottomUp ? height - 1 - row : row;
            Marshal.Copy(IntPtr.Add(source, (int)(from * (long)sourcePitch)), pixels,
                row * width * 4, width * 4);
        }

        return pixels;
    }
}
