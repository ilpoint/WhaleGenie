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
            look.PictureCount);
    }
}
