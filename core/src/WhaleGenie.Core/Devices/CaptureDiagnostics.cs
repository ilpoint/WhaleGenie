namespace WhaleGenie.Core.Devices;

/// <summary>
/// What a picture was taken of, in numbers: the rectangle that was asked for, where the window's
/// outer frame, visible frame and client area were, the size the capture itself reported, how a row
/// of pixels was laid out in memory, and the display layout and scaling that were in force. It
/// travels beside the picture so a wrong picture can be told apart from a wrong preview without
/// taking another one.
/// </summary>
/// <remarks>
/// Every field is optional in the sense that a way of reading the screen that has nothing to say
/// about it leaves it empty or zero. A desktop photograph has no window rectangles; a way that
/// copies pixels through GDI has no row padding to report. What is never optional is where the
/// numbers came from: they are read during the one capture that produced the picture, never
/// re-queried afterwards.
/// </remarks>
public sealed record CaptureDiagnostics(
    ScreenRect Request,
    ScreenRect? Client = null,
    ScreenRect? VisibleFrame = null,
    ScreenSize? ContentSize = null,
    int FrameWidth = 0,
    int FrameHeight = 0,
    uint RowPitch = 0,
    int TightStride = 0,
    CaptureWay Way = CaptureWay.Auto,
    int DisplayCount = 0,
    int ScalePercent = 0);
