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
    int PictureCount);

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
