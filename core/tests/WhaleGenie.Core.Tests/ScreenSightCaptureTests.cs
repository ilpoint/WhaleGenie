using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Core.Variables;
using WhaleGenie.TestSupport;

namespace WhaleGenie.Core.Tests;

/// <summary>
/// Reading one window through the two ways a step reads one: straight at the rectangle it asks for,
/// and out of a whole-window picture kept for the next look. Both have to start from the same
/// client-area rectangle, or the kept path reads a picture shifted by the title bar.
/// </summary>
public class ScreenSightCaptureTests
{
    private static ScreenSight Sight(FakeDeviceLayer devices)
    {
        var variables = new VariableStore();
        var run = new RunState();
        var windows = new WindowFacts(devices, variables, run, EvaluationContext.System);
        return new ScreenSight(devices, variables, run, new StepProgress(), null, windows,
            EvaluationContext.System);
    }

    private static FakeDeviceLayer WindowWithPattern()
    {
        var devices = new FakeDeviceLayer();
        devices.Window.Open.Add(new WindowInfo(4, "Edge",
            new ScreenPoint(100, 50), new ScreenSize(400, 300), false, false));
        devices.Window.ClientOrigins[4] = new ScreenPoint(108, 81);
        devices.Window.ClientSizes[4] = new ScreenSize(400, 260);

        var pixels = new byte[500 * 400 * 4];
        for (var at = 0; at < 500 * 400; at++)
        {
            pixels[(at * 4)] = (byte)(at & 0xFF);
            pixels[(at * 4) + 1] = (byte)((at >> 8) & 0xFF);
            pixels[(at * 4) + 3] = 255;
        }

        devices.Screen.Display = new ImageFrame(500, 400, pixels);
        return devices;
    }

    [Fact]
    public void A_kept_window_picture_is_cut_from_the_same_rectangle_as_a_direct_one()
    {
        var devices = WindowWithPattern();
        var sight = Sight(devices);
        var window = devices.Window.Open[0];

        devices.Frames.CacheMilliseconds = 100;
        var kept = sight.Shot(108, 81, 400, 260, window);

        devices.Frames.CacheMilliseconds = 0;
        var direct = sight.Shot(108, 81, 400, 260, window);

        Assert.Equal(2, devices.Screen.Captures.Count);
        Assert.Equal((108, 81, 400, 260, 4L),
            (devices.Screen.Captures[0].X, devices.Screen.Captures[0].Y,
                devices.Screen.Captures[0].Width, devices.Screen.Captures[0].Height,
                devices.Screen.Captures[0].Window));
        Assert.Equal((108, 81, 400, 260, 4L),
            (devices.Screen.Captures[1].X, devices.Screen.Captures[1].Y,
                devices.Screen.Captures[1].Width, devices.Screen.Captures[1].Height,
                devices.Screen.Captures[1].Window));

        Assert.Equal(kept.Frame.Width, direct.Frame.Width);
        Assert.Equal(kept.Frame.Height, direct.Frame.Height);
        Assert.Equal(kept.Frame.Bgra, direct.Frame.Bgra);
        Assert.Equal(kept.Origin, direct.Origin);
    }
}
