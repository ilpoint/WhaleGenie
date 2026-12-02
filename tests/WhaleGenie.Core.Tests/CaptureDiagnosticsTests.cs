using WhaleGenie.Core.Devices;

namespace WhaleGenie.Core.Tests;

/// <summary>
/// The numbers that travel beside a picture: optional everywhere, so every existing construction
/// keeps working, and explicit when a capture has something to say about how it read the screen.
/// </summary>
public class CaptureDiagnosticsTests
{
    [Fact]
    public void A_picture_taken_without_diagnostics_says_nothing_about_how_it_was_read()
    {
        var shot = new ScreenShot(new ImageFrame(2, 2, new byte[16]), new ScreenPoint(3, 4),
            CaptureWay.Gdi);

        Assert.Null(shot.Diagnostics);
        Assert.Equal(CaptureWay.Gdi, shot.Method);
    }

    [Fact]
    public void Diagnostics_keep_the_numbers_they_were_given()
    {
        var diagnostics = new CaptureDiagnostics(
            new ScreenRect(10, 20, 30, 40),
            Client: new ScreenRect(12, 25, 28, 35),
            VisibleFrame: new ScreenRect(10, 20, 32, 42),
            ContentSize: new ScreenSize(32, 42),
            FrameWidth: 32,
            FrameHeight: 42,
            RowPitch: 128,
            TightStride: 128,
            Way: CaptureWay.GraphicsCapture,
            DisplayCount: 1,
            ScalePercent: 100);

        Assert.Equal(new ScreenRect(10, 20, 30, 40), diagnostics.Request);
        Assert.Equal(new ScreenRect(12, 25, 28, 35), diagnostics.Client);
        Assert.Equal(new ScreenSize(32, 42), diagnostics.ContentSize);
        Assert.Equal(128u, diagnostics.RowPitch);
        Assert.Equal(100, diagnostics.ScalePercent);
    }
}
