using System.Runtime.InteropServices;

namespace WhaleGenie.GraphicsCapture.Tests;

/// <summary>
/// Reading rows out of a surface that pads them: what comes back is always the width that was asked
/// for, four bytes to a pixel, with the padding dropped rather than folded into the next row. This
/// is the difference between a picture and the sideways smear that a wrong row pitch produces.
/// </summary>
public class PixelRowsTests
{
    private static byte Value(int row, int column, int channel) => (byte)(((row * 31) + column + channel) & 0xFF);

    [Theory]
    [InlineData(2560, 8, 10240u)]
    [InlineData(2560, 8, 10496u)]
    [InlineData(2559, 4, 10240u)]
    public void Rows_come_back_at_the_width_asked_for_without_padding(int width, int height,
        uint sourcePitch)
    {
        var buffer = new byte[(long)sourcePitch * height];
        for (var row = 0; row < height; row++)
        {
            for (var column = 0; column < width; column++)
            {
                for (var channel = 0; channel < 4; channel++)
                {
                    buffer[(long)row * sourcePitch + (column * 4) + channel] =
                        Value(row, column, channel);
                }
            }
        }

        var source = Marshal.AllocHGlobal(buffer.Length);
        try
        {
            Marshal.Copy(buffer, 0, source, buffer.Length);

            var pixels = PixelRows.CopyPacked(source, width, height, sourcePitch);

            Assert.Equal(width * height * 4, pixels.Length);
            for (var row = 0; row < height; row++)
            {
                for (var column = 0; column < width; column++)
                {
                    for (var channel = 0; channel < 4; channel++)
                    {
                        Assert.Equal(Value(row, column, channel),
                            pixels[(row * width + column) * 4 + channel]);
                    }
                }
            }
        }
        finally
        {
            Marshal.FreeHGlobal(source);
        }
    }

    [Fact]
    public void A_bottom_up_surface_is_turned_the_right_way_up()
    {
        const int width = 4;
        const int height = 3;
        const uint pitch = width * 4;
        var buffer = new byte[pitch * height];
        for (var row = 0; row < height; row++)
        {
            for (var column = 0; column < width; column++)
            {
                buffer[(row * pitch) + (column * 4)] = (byte)(row + 1);
            }
        }

        var source = Marshal.AllocHGlobal(buffer.Length);
        try
        {
            Marshal.Copy(buffer, 0, source, buffer.Length);

            var pixels = PixelRows.CopyPacked(source, width, height, pitch, sourceBottomUp: true);

            Assert.Equal(3, pixels[0]);
            Assert.Equal(2, pixels[width * 4]);
            Assert.Equal(1, pixels[width * 4 * 2]);
        }
        finally
        {
            Marshal.FreeHGlobal(source);
        }
    }

    /// <summary>
    /// A surface whose rows are narrower than the pixels being read would have every row walk into
    /// the next one. That is refused rather than copied: a picture that is not what was asked for is
    /// worse than a capture that says it failed.
    /// </summary>
    [Fact]
    public void A_row_narrower_than_the_pixels_is_refused()
    {
        var source = Marshal.AllocHGlobal(64);
        try
        {
            Assert.Throws<CaptureFailedException>(
                () => PixelRows.CopyPacked(source, 100, 2, 128));
        }
        finally
        {
            Marshal.FreeHGlobal(source);
        }
    }
}
