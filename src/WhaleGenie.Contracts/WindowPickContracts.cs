namespace WhaleGenie.Contracts;

/// <summary>
/// What the window picker paints over the desktop: the frame around the window under the pointer,
/// the readout beside it, and the title/program the readout carries. Coordinates are CSS pixels
/// relative to the full-screen picker window, so the page can draw without knowing the screen DPI.
/// </summary>
[BridgeContract]
public sealed record WindowPickFrame(
    bool HasTarget,
    double Left,
    double Top,
    double Width,
    double Height,
    double HintLeft,
    double HintTop,
    double HintWidth,
    double HintHeight,
    string Title,
    string Program,
    bool CanConfirm);
