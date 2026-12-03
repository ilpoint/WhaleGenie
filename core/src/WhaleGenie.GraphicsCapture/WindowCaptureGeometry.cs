namespace WhaleGenie.GraphicsCapture;

/// <summary>Which of a window's rectangles one capture's content belongs to.</summary>
internal enum WindowContentKind
{
    /// <summary>The frame as it is seen on screen, title bar and all.</summary>
    VisibleFrame,

    /// <summary>The client area alone: what the window itself draws in.</summary>
    Client,
}

/// <summary>
/// Works out where on the screen a window capture's pixels begin. A window has three rectangles —
/// the outer frame Windows reports, the frame as it is actually seen, and the client area — and a
/// capture reports its own content size. The content size is what says which of the three the pixels
/// are: matching the visible frame means the picture includes the title bar, matching the client
/// area means it does not. Anything else cannot be accounted for, and handing back a picture whose
/// corner was guessed is the one thing this must never do.
/// </summary>
internal static class WindowCaptureGeometry
{
    /// <summary>
    /// The screen corner the pixels of <paramref name="contentSize"/> belong at, or false when the
    /// size matches neither the visible frame nor the client area. The outer frame is carried along
    /// for the diagnostic trail; it is never a capture's own rectangle because Windows Graphics
    /// Capture draws what is seen rather than the invisible border around it.
    /// </summary>
    public static bool TryDerive(WindowPlaces frame, WindowPlaces visible, WindowPlaces content,
        ScreenSize contentSize, out WindowPlaces origin, out WindowContentKind kind)
    {
        _ = frame;

        if (Matches(contentSize, visible))
        {
            origin = visible;
            kind = WindowContentKind.VisibleFrame;
            return true;
        }

        if (Matches(contentSize, content))
        {
            origin = content;
            kind = WindowContentKind.Client;
            return true;
        }

        origin = default;
        kind = default;
        return false;
    }

    private static bool Matches(ScreenSize size, WindowPlaces places)
        => size.Width == places.Width && size.Height == places.Height;
}
