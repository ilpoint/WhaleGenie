using System.Diagnostics;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Core.Variables;
using WhaleGenie.TestSupport;

namespace WhaleGenie.Core.Tests;

/// <summary>
/// The cache lifetime is a setting anywhere from zero to one thousand milliseconds. At zero a look
/// always reads the screen again; at every positive value a picture may be reused up to and
/// including its age limit, and one millisecond later it must be replaced. The clock is injected so
/// every value in the range is walked without sleeping.
/// </summary>
public class FrameCacheLifetimeTests
{
    public static IEnumerable<object[]> EveryLifetime => Enumerable.Range(0, 1001).Select(v => new object[] { v });

    private static ScreenSight Sight(FakeDeviceLayer devices)
    {
        var variables = new VariableStore();
        var run = new RunState();
        var windows = new WindowFacts(devices, variables, run, EvaluationContext.System);
        return new ScreenSight(devices, variables, run, new StepProgress(), null, windows,
            EvaluationContext.System);
    }

    private static ImageFrame Pattern(byte value)
    {
        var pixels = new byte[100 * 50 * 4];
        for (var at = 0; at < 100 * 50; at++)
        {
            pixels[(at * 4)] = value;
            pixels[(at * 4) + 1] = value;
            pixels[(at * 4) + 2] = value;
            pixels[(at * 4) + 3] = 255;
        }

        return new ImageFrame(100, 50, pixels);
    }

    private static byte Value(ScreenShot shot) => shot.Frame.Bgra[0];

    private static long Ms(int milliseconds) => (long)milliseconds * Stopwatch.Frequency / 1000;

    [Theory]
    [MemberData(nameof(EveryLifetime))]
    public void Every_cache_lifetime_from_zero_to_a_thousand_never_hands_back_a_stale_picture(
        int lifetimeMs)
    {
        var devices = new FakeDeviceLayer();
        var now = 0L;
        devices.Frames.Clock = () => now;
        devices.Frames.CacheMilliseconds = lifetimeMs;
        devices.Screen.Display = Pattern(10);
        var sight = Sight(devices);

        var first = sight.Shot(0, 0, 20, 20);
        Assert.Equal((byte)10, Value(first));

        devices.Screen.Display = Pattern(20);
        now = Ms(lifetimeMs);
        var within = sight.Shot(0, 0, 20, 20);
        if (lifetimeMs == 0)
        {
            Assert.Equal((byte)20, Value(within));
        }
        else
        {
            Assert.Equal((byte)10, Value(within));
        }

        // One millisecond past the limit is old whatever the value was.
        now = Ms(lifetimeMs + 1);
        var after = sight.Shot(0, 0, 20, 20);
        Assert.Equal((byte)20, Value(after));
    }

    [Theory]
    [InlineData(1, 0, true)]
    [InlineData(1, 1, true)]
    [InlineData(1, 2, false)]
    [InlineData(1000, 999, true)]
    [InlineData(1000, 1000, true)]
    [InlineData(1000, 1001, false)]
    public void A_picture_is_reused_through_its_whole_lifetime_and_not_one_millisecond_after(
        int lifetimeMs, int ageMs, bool reusable)
    {
        var now = 0L;
        var shelf = new FrameShelf
        {
            CacheMilliseconds = lifetimeMs,
            Clock = () => now,
        };
        var shot = new ScreenShot(new ImageFrame(1, 1, [1, 2, 3, 4]),
            new ScreenPoint(0, 0), CaptureWay.Gdi);
        shelf.Keep(7, CaptureWay.Gdi, shot);

        now = Ms(ageMs);
        Assert.Equal(reusable, shelf.Recall(7, CaptureWay.Gdi, lifetimeMs, out _));
    }

    [Fact]
    public void Turning_the_cache_off_clears_everything_already_kept()
    {
        var shelf = new FrameShelf { CacheMilliseconds = 1000 };
        shelf.Keep(7, CaptureWay.Gdi,
            new ScreenShot(new ImageFrame(1, 1, [1, 2, 3, 4]), new ScreenPoint(0, 0), CaptureWay.Gdi));

        shelf.CacheMilliseconds = 0;

        Assert.False(shelf.Recall(7, CaptureWay.Gdi, 1000, out _));
    }

    [Fact]
    public void The_lifetime_range_is_the_whole_setting_range()
    {
        Assert.Equal(0, EveryLifetime.First()[0]);
        Assert.Equal(1000, EveryLifetime.Last()[0]);
        Assert.Equal(1001, EveryLifetime.Count());
    }
}
