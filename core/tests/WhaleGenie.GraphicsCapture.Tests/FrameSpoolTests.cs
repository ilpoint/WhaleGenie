using System.Diagnostics;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.GraphicsCapture.Tests;

/// <summary>
/// The frame pool must be kept drained: Windows drops new frames while it is full, so a capture
/// after a pause would otherwise return the old frame that was already waiting. These cases check
/// the spool keeps only the newest frame, rebuilds for a resized window and handles a Windows that
/// does not have the minimum-update-interval interface.
/// </summary>
public class FrameSpoolTests
{
    private static readonly ScreenSize Size = new(100, 50);

    [Fact]
    public void A_single_buffer_that_is_never_drained_keeps_the_old_frame_and_drops_the_new_one()
    {
        var pool = new FakeFramePool(1);
        pool.Arrive(Size, "A");
        pool.Arrive(Size, "B");

        Assert.Equal(1, pool.DroppedCount);
        Assert.Equal("A", Assert.IsType<FakeCapturedFrame>(pool.TryTakeNext()).Id);
    }

    [Fact]
    public void The_spool_hands_over_the_newest_frame_and_gives_the_previous_one_back()
    {
        var pool = new FakeFramePool(2);
        using var spool = new FrameSpool(pool, Stopwatch.GetTimestamp);
        spool.Start();

        pool.Arrive(Size, "A", 1);
        pool.Arrive(Size, "B", 2);

        using var newest = spool.WaitForNewest(100);
        Assert.Equal("B", Assert.IsType<FakeCapturedFrame>(newest).Id);
        Assert.True(pool.ReleasedCount >= 1);
    }

    [Fact]
    public void A_pause_before_the_next_frame_does_not_bring_the_old_frame_back()
    {
        var pool = new FakeFramePool(2);
        using var spool = new FrameSpool(pool, Stopwatch.GetTimestamp);
        spool.Start();

        pool.Arrive(Size, "A");
        using (var first = spool.WaitForNewest(100))
        {
            Assert.Equal("A", Assert.IsType<FakeCapturedFrame>(first).Id);
        }

        // No frame arrives during the pause. A new one after it must win over the old one.
        pool.Arrive(Size, "B");
        using var second = spool.WaitForNewest(100);
        Assert.Equal("B", Assert.IsType<FakeCapturedFrame>(second).Id);
    }

    [Fact]
    public void Recreating_for_a_resized_window_releases_the_old_frame_and_uses_the_new_size()
    {
        var pool = new FakeFramePool(2);
        using var spool = new FrameSpool(pool, Stopwatch.GetTimestamp);
        spool.Start();
        pool.Arrive(Size, "A");
        using (var first = spool.WaitForNewest(100))
        {
            Assert.Equal("A", Assert.IsType<FakeCapturedFrame>(first).Id);
        }

        pool.Arrive(Size, "B");
        var resized = new ScreenSize(80, 40);
        spool.Recreate(resized);

        Assert.Equal(resized, pool.RecreatedSize);
        pool.Arrive(resized, "C");
        using var newest = spool.WaitForNewest(100);
        Assert.Equal("C", Assert.IsType<FakeCapturedFrame>(newest).Id);
    }

    [Fact]
    public void A_windows_without_the_minimum_interval_interface_answers_false_without_failing()
    {
        var pool = new FakeFramePool(2) { SupportsMinUpdateInterval = false };

        Assert.False(pool.TrySetMinUpdateInterval(TimeSpan.FromMilliseconds(1)));
        Assert.Equal(TimeSpan.FromMilliseconds(1), pool.MinUpdateInterval);
    }
}
