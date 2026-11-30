namespace WhaleGenie.Contracts;

/// <summary>
/// The edge or corner a window is being stretched from. The page draws the grips because the web
/// view covers the client area; the window turns each one into the frame's own hit test.
/// </summary>
public enum WindowEdge
{
    Left,
    Right,
    Top,
    Bottom,
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}
