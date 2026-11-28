using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>
/// One frozen look handed to the web picker. The picture travels as a data URL; the boxes and the
/// centre are screen coordinates, and the page subtracts <see cref="OriginX"/> /
/// <see cref="OriginY"/> to place them on the picture.
/// </summary>
[BridgeContract]
public sealed record LookPickRequest(
    int RequestId,
    string Mode,
    string Image,
    int Width,
    int Height,
    int OriginX,
    int OriginY,
    int CentreX,
    int CentreY,
    IReadOnlyList<LookPickBox> Boxes,
    int ChosenIndex,
    IReadOnlyList<string> Entries,
    IReadOnlyList<string> Variables);

/// <summary>One mark the engine found on the frozen picture, in screen pixels.</summary>
[BridgeContract]
public sealed record LookPickBox(int X, int Y, int Width, int Height);
