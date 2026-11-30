using WhaleGenie.Views;
using Xunit;

namespace WhaleGenie.Tests;

/// <summary>The window picker frame keeps its middle punched out, so the target stays clickable.</summary>
public class WindowPickWindowTests
{
    [Fact]
    public void The_frame_is_only_the_border()
    {
        Assert.True(WindowPickWindow.OnFrame(0, 40, 0, 0, 200, 100, 3));
        Assert.True(WindowPickWindow.OnFrame(199, 40, 0, 0, 200, 100, 3));
        Assert.False(WindowPickWindow.OnFrame(50, 50, 0, 0, 200, 100, 3));
        Assert.False(WindowPickWindow.OnFrame(220, 50, 0, 0, 200, 100, 3));
    }

    [Fact]
    public void A_window_narrower_than_the_frame_has_no_middle_to_punch_out()
    {
        Assert.False(WindowPickWindow.OnFrame(1, 1, 0, 0, 6, 20, 3));
    }
}
