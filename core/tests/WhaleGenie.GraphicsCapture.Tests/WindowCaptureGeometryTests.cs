using WhaleGenie.Core.Devices;

namespace WhaleGenie.GraphicsCapture.Tests;

/// <summary>
/// Which corner a window capture starts at, worked out from the size the capture itself reports.
/// Getting this wrong shifts every picture by the title bar; refusing a size that matches nothing
/// is what keeps a guessed corner out of the engine.
/// </summary>
public class WindowCaptureGeometryTests
{
    private static readonly WindowPlaces Frame = new(100, 50, 520, 340);
    private static readonly WindowPlaces Visible = new(108, 58, 504, 324);
    private static readonly WindowPlaces Content = new(108, 89, 504, 293);

    [Fact]
    public void A_picture_the_size_of_the_visible_frame_starts_at_its_corner()
    {
        var found = WindowCaptureGeometry.TryDerive(Frame, Visible, Content,
            new ScreenSize(504, 324), out var origin, out var kind);

        Assert.True(found);
        Assert.Equal(WindowContentKind.VisibleFrame, kind);
        Assert.Equal(Visible, origin);
    }

    [Fact]
    public void A_picture_the_size_of_the_client_area_starts_where_the_client_starts()
    {
        var found = WindowCaptureGeometry.TryDerive(Frame, Visible, Content,
            new ScreenSize(504, 293), out var origin, out var kind);

        Assert.True(found);
        Assert.Equal(WindowContentKind.Client, kind);
        Assert.Equal(Content, origin);
    }

    [Fact]
    public void A_picture_matching_neither_rectangle_is_refused()
    {
        var found = WindowCaptureGeometry.TryDerive(Frame, Visible, Content,
            new ScreenSize(512, 300), out _, out _);

        Assert.False(found);
    }
}
