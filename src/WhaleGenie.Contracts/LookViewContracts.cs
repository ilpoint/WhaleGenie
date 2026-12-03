using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>
/// One picture a step looked at, with the marks the engine made on it. The image may be a
/// full-resolution look or a debugger thumbnail: both sizes travel, because every mark is in
/// screen pixels while the page draws on whatever the data URL turned out to be.
/// </summary>
[BridgeContract]
public sealed record LookView(
    string Image,
    int FrameWidth,
    int FrameHeight,
    int ImageWidth,
    int ImageHeight,
    int OriginX,
    int OriginY,
    int CentreX,
    int CentreY,
    IReadOnlyList<LookMark> Marks,
    int ChosenIndex,
    string Kind,
    double? Minimum,
    string Note,
    string Source,
    string Method,
    int PictureNumber,
    int PictureCount,
    LookMetadata? Metadata = null);

/// <summary>A width and a height in pixels, as the preview reports them.</summary>
[BridgeContract]
public sealed record LookSize(int Width, int Height);

/// <summary>A rectangle in screen pixels, as the preview reports where a frame was taken.</summary>
[BridgeContract]
public sealed record LookRect(int X, int Y, int Width, int Height);

/// <summary>
/// The numbers behind one preview frame: the resolution it was taken at, the display scaling and
/// device pixel ratio that were in force, how the frame was rendered and captured, which window it
/// came from, and the rectangle that was captured. They travel with the picture so a frame that
/// looks wrong can be told apart from a preview that draws it wrong.
/// </summary>
[BridgeContract]
public sealed record LookMetadata(
    LookSize Resolution,
    int ScalePercent,
    double DevicePixelRatio,
    string RenderMethod,
    string CaptureMethod,
    string TargetWindow,
    LookRect CaptureRect);

/// <summary>One mark on a looked-at picture, in screen pixels, with the role it played.</summary>
[BridgeContract]
public sealed record LookMark(
    int X,
    int Y,
    int Width,
    int Height,
    string Role,
    double Score,
    string Label);
