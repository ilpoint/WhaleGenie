using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Runtime;
using Xunit;

namespace WhaleGenie.Tests;

/// <summary>
/// The saved marked picture is the frame itself with the marks drawn on a copy: the run's own
/// pixels stay untouched, and a hit keeps the colour the viewer uses.
/// </summary>
public class LookImageWriterTests
{
    [Fact]
    public void A_marked_frame_keeps_the_original_and_draws_the_hit()
    {
        var frame = new ImageFrame(10, 10, new byte[10 * 10 * 4]);
        var look = new StepLook
        {
            StepId = "s1",
            StepType = "vision.findImage",
            Kind = LookKind.Template,
            Frame = frame,
            Origin = new ScreenPoint(100, 200),
            Boxes =
            [
                new LookBox(new ImageMatch(1, new ScreenPoint(102, 203), new ScreenSize(4, 2)),
                    LookRole.Hit),
            ],
            ChosenIndex = 1,
        };

        var marked = LookImageWriter.Marked(look);

        const int at = ((3 * 10) + 2) * 4;
        Assert.Equal(0x5F, marked.Bgra[at]);
        Assert.Equal(0xBF, marked.Bgra[at + 1]);
        Assert.Equal(0x3F, marked.Bgra[at + 2]);
        Assert.Equal(0, frame.Bgra[at]);
    }

    [Fact]
    public void A_target_is_drawn_as_a_crosshair_around_its_pixel()
    {
        var frame = new ImageFrame(9, 9, new byte[9 * 9 * 4]);
        var look = new StepLook
        {
            StepId = "s1",
            StepType = "vision.findImage",
            Kind = LookKind.Template,
            Frame = frame,
            Origin = new ScreenPoint(100, 200),
            Boxes =
            [
                new LookBox(new ImageMatch(1, new ScreenPoint(104, 204), new ScreenSize(1, 1)),
                    LookRole.Target),
            ],
            ChosenIndex = 1,
        };

        var marked = LookImageWriter.Marked(look);

        Assert.Equal(0xFF, marked.Bgra[((4 * 9) + 2) * 4 + 2]);
        Assert.Equal(0xFF, marked.Bgra[((4 * 9) + 8) * 4 + 2]);
        Assert.Equal(0xFF, marked.Bgra[((2 * 9) + 4) * 4 + 2]);
        Assert.Equal(0xFF, marked.Bgra[((8 * 9) + 4) * 4 + 2]);
    }
}
