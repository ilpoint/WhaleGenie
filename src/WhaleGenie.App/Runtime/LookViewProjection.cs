using System;
using System.Linq;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Runtime;

/// <summary>
/// Turns what the engine saw into the one shape both the editor picker and the run viewer draw.
/// The frame and its origin are passed in because the picker may show more than the look's own
/// search area, while the marks are always the engine's screen pixels.
/// </summary>
internal static class LookViewProjection
{
    public static LookView Create(StepLook look, string image,
        int frameWidth, int frameHeight, int imageWidth, int imageHeight,
        int originX, int originY)
    {
        var chosen = look.ChosenIndex > 0 && look.ChosenIndex <= look.Boxes.Count
            ? look.Boxes[look.ChosenIndex - 1].Match.Center
            : new ScreenPoint(originX + (frameWidth / 2), originY + (frameHeight / 2));

        return new LookView(
            image,
            frameWidth,
            frameHeight,
            imageWidth,
            imageHeight,
            originX,
            originY,
            chosen.X,
            chosen.Y,
            [.. look.Boxes.Select(box => new LookMark(
                box.Match.Location.X,
                box.Match.Location.Y,
                box.Match.Size.Width,
                box.Match.Size.Height,
                box.Role.ToString().ToLowerInvariant(),
                box.Match.Score,
                box.Label ?? string.Empty))],
            look.ChosenIndex,
            look.Kind.ToString().ToLowerInvariant(),
            look.Minimum,
            look.Note ?? string.Empty,
            look.Source,
            look.Method == CaptureWay.Auto ? string.Empty : CaptureWayNames.Written(look.Method),
            look.PictureNumber,
            look.PictureCount,
            MetadataFor(look, frameWidth, frameHeight, originX, originY));
    }

    /// <summary>
    /// The numbers a preview frame carries: the frame's own resolution, the display scaling behind
    /// it, the way it was rendered and captured, the window it came from and the rectangle that was
    /// captured. A look from a device that reported no diagnostics still gets the frame's own
    /// numbers so the viewer can say what it is drawing.
    /// </summary>
    public static LookMetadata MetadataFor(StepLook look, int frameWidth, int frameHeight,
        int originX, int originY)
    {
        var capture = look.Capture;
        var scale = capture?.ScalePercent ?? 0;
        var method = capture is { Way: not CaptureWay.Auto } ? capture.Way : look.Method;
        var rect = capture is { } known
            ? new LookRect(known.Request.Left, known.Request.Top, known.Request.Width,
                known.Request.Height)
            : new LookRect(originX, originY, frameWidth, frameHeight);

        return new LookMetadata(
            new LookSize(frameWidth, frameHeight),
            scale,
            scale > 0 ? Math.Round(scale / 100.0, 2) : 0,
            "bgra",
            method == CaptureWay.Auto ? string.Empty : CaptureWayNames.Written(method),
            look.Source,
            rect);
    }
}
