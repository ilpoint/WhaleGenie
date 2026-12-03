using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Runtime;
using Xunit;

namespace WhaleGenie.Tests;

/// <summary>
/// What a preview frame carries beside its picture: the resolution, scaling and capture rectangles
/// that let a wrong picture be told apart from a preview that draws it wrong.
/// </summary>
public class LookMetadataTests
{
    [Fact]
    public void A_capture_with_diagnostics_reports_the_numbers_it_was_taken_with()
    {
        var frame = new ImageFrame(2560, 1400, new byte[2560 * 1400 * 4]);
        var diagnostics = new CaptureDiagnostics(
            new ScreenRect(0, 0, 2560, 1400),
            Client: new ScreenRect(0, 40, 2560, 1400),
            VisibleFrame: new ScreenRect(0, 0, 2560, 1440),
            ContentSize: new ScreenSize(2560, 1440),
            FrameWidth: 2560,
            FrameHeight: 1440,
            RowPitch: 10240,
            TightStride: 10240,
            Way: CaptureWay.GraphicsCapture,
            DisplayCount: 1,
            ScalePercent: 100);
        var look = new StepLook
        {
            StepId = "s1",
            StepType = "vision.findImage",
            Kind = LookKind.Template,
            Frame = frame,
            Origin = new ScreenPoint(0, 40),
            Source = "Edge",
            Capture = diagnostics,
        };

        var view = LookViewProjection.Create(look, "data:", frame.Width, frame.Height,
            frame.Width, frame.Height, look.Origin.X, look.Origin.Y);

        Assert.NotNull(view.Metadata);
        Assert.Equal(new LookSize(2560, 1400), view.Metadata.Resolution);
        Assert.Equal(100, view.Metadata.ScalePercent);
        Assert.Equal(1, view.Metadata.DevicePixelRatio);
        Assert.Equal("bgra", view.Metadata.RenderMethod);
        Assert.Equal("graphicsCapture", view.Metadata.CaptureMethod);
        Assert.Equal("Edge", view.Metadata.TargetWindow);
        Assert.Equal(new LookRect(0, 0, 2560, 1400), view.Metadata.CaptureRect);
    }

    [Fact]
    public void A_look_without_diagnostics_still_reports_the_frame_it_is_drawing()
    {
        var frame = new ImageFrame(100, 50, new byte[100 * 50 * 4]);
        var look = new StepLook
        {
            StepId = "s2",
            StepType = "vision.capture",
            Kind = LookKind.Capture,
            Frame = frame,
            Origin = new ScreenPoint(3, 4),
        };

        var view = LookViewProjection.Create(look, "data:", frame.Width, frame.Height,
            frame.Width, frame.Height, 3, 4);

        Assert.NotNull(view.Metadata);
        Assert.Equal(new LookSize(100, 50), view.Metadata.Resolution);
        Assert.Equal(0, view.Metadata.ScalePercent);
        Assert.Equal(0, view.Metadata.DevicePixelRatio);
        Assert.Equal(new LookRect(3, 4, 100, 50), view.Metadata.CaptureRect);
    }
}
