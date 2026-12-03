namespace WhaleGenie.GraphicsCapture;

/// <summary>
/// Takes pictures of the screen for everything that needs one: a window, or the desktop, read the
/// way the caller says. What each way can and cannot do is the ways' own business; what is decided
/// here is which way is reached for, and which sessions are kept between looks.
/// </summary>
/// <remarks>
/// Sessions are kept because opening one builds a graphics device and a pool of pictures — far more
/// than reading a frame — and because a session opened and let go of for every look makes the
/// capture border Windows draws flicker on and off while a macro reads the same thing over and over.
/// The graphics work happens on threads belonging to the ways themselves, since the calls come from
/// the engine's thread and from the interface's.
/// </remarks>
public sealed class ScreenGrabber : IDisposable
{
    /// <summary>
    /// The display's own picture of itself, taken on first use: a process is allowed to duplicate a
    /// display once, so the whole program shares one.
    /// </summary>
    private DesktopDuplicator? _duplicator;

    private readonly IPictureSources _sources;

    private readonly Func<ScreenLayout> _displays;

    /// <summary>
    /// Keeps a capture from being taken away just as it is being read. A close waits for the reads
    /// already under way, and a read that starts after it finds the sessions gone and opens its own.
    /// </summary>
    private readonly ReaderWriterLockSlim _access = new();

    /// <summary>Keeps the session table and the desktop duplication consistent between readers.</summary>
    private readonly object _openGate = new();

    /// <summary>
    /// Settles the question of whether a read may still begin while a close is taking the lock
    /// away. The read lock is held for the whole capture, so it cannot also guard its own entry.
    /// </summary>
    private readonly object _lifeGate = new();

    /// <summary>
    /// One session per window, and one per display of the desktop: a window is kept under its
    /// handle, and a display under the rectangle it holds.
    /// </summary>
    private readonly Dictionary<SourceKey, IPictureSource> _open = [];

    /// <summary>
    /// Windows that could not be opened for reading this way at all. Opening one fails every time, so
    /// a macro looking at the same window in a loop would pay for a failed attempt on every look;
    /// what is remembered is the window, not the attempt, because it is the window that cannot be
    /// read this way. Only windows: a display whose duplication cannot be opened now may be free in
    /// a moment, and the way to tell is to ask again.
    /// </summary>
    private readonly HashSet<long> _refused = [];

    /// <summary>
    /// Whether everything this grabber opened has already been let go of. Closing twice is not a
    /// second request to close: the capture thread is gone after the first one, so asking it to run
    /// anything again would turn a harmless double release into an exception on the way out.
    /// </summary>
    private bool _disposed;

    /// <summary>A grabber reading this machine's screen.</summary>
    public ScreenGrabber() : this(new WindowsGraphicsCapture(), Displays.Read)
    {
    }

    /// <summary>
    /// The same, with somewhere else for the sessions to come from, so a check can drive the caching
    /// and the trying of the ways without a screen being there, and somewhere else for the desktop's
    /// own layout to come from, so a check can read a machine with more than one display.
    /// </summary>
    internal ScreenGrabber(IPictureSources sources, Func<ScreenLayout>? displays = null)
    {
        _sources = sources;
        _displays = displays ?? Displays.Read;
    }

    /// <summary>
    /// How the desktop is laid out right now. Read afresh rather than kept: a display is plugged in,
    /// unplugged or rearranged while the program runs, and a macro that keeps reading the screen
    /// should follow the desk it is on rather than the desk it started on.
    /// </summary>
    public ScreenLayout Desktop() => _displays();

    /// <summary>
    /// Whether this machine can read a window through Graphics Capture at all. A machine with none
    /// is not going to grow one while a macro runs, which is what makes this worth asking once.
    /// </summary>
    public bool CanUseGraphicsCapture => _sources.Available;

    /// <summary>
    /// The rectangle that was asked for, out of the window that was named or off the desktop, taken
    /// the way that was asked for. Naming no window is reading the desktop.
    /// </summary>
    public ScreenGrab Grab(long window, int x, int y, int width, int height, CaptureWay way)
    {
        lock (_lifeGate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            _access.EnterReadLock();
        }

        try
        {
            return GrabWhileOpen(window, x, y, width, height, way);
        }
        finally
        {
            _access.ExitReadLock();
        }
    }

    private ScreenGrab GrabWhileOpen(long window, int x, int y, int width, int height,
        CaptureWay way)
    {
        if (width <= 0 || height <= 0)
        {
            throw new EmptyRegionException($"{width}x{height}");
        }

        var ways = way == CaptureWay.Auto
            ? Automatic(window != 0, CanUseGraphicsCapture)
            : [way];

        foreach (var candidate in ways[..^1])
        {
            try
            {
                return Completed(Take(candidate, window, x, y, width, height), x, y, width, height);
            }
            catch (CaptureFailedException) when (candidate == CaptureWay.GraphicsCapture)
            {
                // Graphics Capture opened this window but could not deliver a frame that matches
                // what it is reading. Falling through to PrintWindow would answer with a half-drawn
                // or shifted picture of the same window, which is exactly the wrong picture this
                // path is meant to stop; the session has already been reopened once by Read.
                throw;
            }
            catch (Exception error)
                when (error is CaptureUnavailableException or CaptureFailedException)
            {
                // The next way may still answer, and a picture somewhere is worth more than a
                // failure: what could not be done is said only when nothing else works.
            }
        }

        // The last way is tried without a way out of it: reading the pixels off the screen is the one
        // that always answers something, and a failure there is the failure of what was asked for.
        return Completed(Take(ways[^1], window, x, y, width, height), x, y, width, height);
    }

    /// <summary>
    /// The picture with the layout it was taken under beside it. The request is already recorded by
    /// <see cref="Placement.Of"/>; what the grabber alone knows is how many displays were laid out,
    /// which is what tells a wrong window apart from a wrong desk.
    /// </summary>
    private ScreenGrab Completed(ScreenGrab grab, int x, int y, int width, int height)
    {
        if (grab.Diagnostics is not { } diagnostics)
        {
            return grab;
        }

        return grab with
        {
            Diagnostics = diagnostics with
            {
                Request = new ScreenRect(x, y, width, height),
                DisplayCount = Math.Max(1, Desktop().Displays.Count),
            },
        };
    }

    /// <summary>
    /// The ways the automatic choice tries, best first. Written out as a list rather than folded into
    /// the trying, so that the order — what each way finds against what it costs — can be read and
    /// checked on its own.
    /// </summary>
    internal static CaptureWay[] Automatic(bool window, bool graphicsCapture)
        => window
            ? graphicsCapture
                ? [CaptureWay.GraphicsCapture, CaptureWay.PrintWindow, CaptureWay.Gdi]
                : [CaptureWay.PrintWindow, CaptureWay.Gdi]
            : [CaptureWay.DesktopDuplication, CaptureWay.Gdi];

    private ScreenGrab Take(CaptureWay way, long window, int x, int y, int width, int height)
        => way switch
        {
            CaptureWay.Gdi => WindowsDesktop.Copy(x, y, width, height),
            CaptureWay.DesktopDuplication => Duplicated(x, y, width, height),
            CaptureWay.PrintWindow => Printed(window, x, y, width, height),
            CaptureWay.GraphicsCapture => Grabbed(window, x, y, width, height),
            _ => throw new CaptureUnavailableException($"there is no way of reading the screen: {way}"),
        };

    /// <summary>
    /// The display's own picture of itself, handed over by the graphics card: the cheapest way to
    /// read the whole screen, and the only one that finds a game filling it on its own. A machine
    /// whose card will not hand one over is refused rather than quietly answered some other way,
    /// because this way was asked for by name.
    /// </summary>
    private ScreenGrab Duplicated(int x, int y, int width, int height)
        => Duplicator().Try(x, y, width, height)
            ?? throw new CaptureUnavailableException(
                "the graphics card will not hand over this display");

    private DesktopDuplicator Duplicator()
    {
        lock (_openGate)
        {
            return _duplicator ??= SharedDesktopDuplicator.Take();
        }
    }

    /// <summary>
    /// One window asked to draw itself. What it draws is the whole window, so the part that was
    /// asked for is cut out of it.
    /// </summary>
    private static ScreenGrab Printed(long window, int x, int y, int width, int height)
    {
        var places = WindowsDesktop.Geometry(window);
        var whole = WindowsDesktop.Print(window, places.Frame);
        return Placement.Of(whole, places.Frame.X, places.Frame.Y, x, y, width, height);
    }

    /// <summary>
    /// One window, or the display, read the way the screen shows it: what the window shows is read
    /// out of the machinery that composes it, so a game another window is covering still comes out.
    /// The whole desktop takes one session per display, because Windows composes one picture per
    /// display and has no item that covers two of them.
    /// </summary>
    private ScreenGrab Grabbed(long window, int x, int y, int width, int height)
    {
        if (window == 0)
        {
            return GrabbedDesktop(x, y, width, height);
        }

        if (_refused.Contains(window))
        {
            throw new CaptureUnavailableException($"{window:X} (refused earlier)");
        }

        var picture = Read(window);
        return Placement.Of(picture.Grab, picture.X, picture.Y, x, y, width, height);
    }

    /// <summary>
    /// The desktop, a display at a time: every display the rectangle covers is read through its own
    /// session and the part of it that falls inside the rectangle is copied into one picture. The
    /// sessions are kept the same way a window's is, so a macro reading the same corner of the desk
    /// over and over does not open one each look.
    /// </summary>
    private ScreenGrab GrabbedDesktop(int x, int y, int width, int height)
    {
        var pieces = ScreenPlacement.Pieces(Desktop(), x, y, width, height);
        if (pieces.Count == 1)
        {
            var only = pieces[0];
            var picture = Read(SourceKey.OfDisplay(only.Display));
            return Placement.Of(picture.Grab, picture.X, picture.Y, x, y, width, height);
        }

        var pixels = new byte[(long)width * height * 4];
        var way = CaptureWay.GraphicsCapture;
        CaptureDiagnostics? diagnostics = null;
        foreach (var piece in pieces)
        {
            var picture = Read(SourceKey.OfDisplay(piece.Display));
            Placement.Blit(picture.Grab, piece.SourceX, piece.SourceY, pixels, width,
                piece.ToX, piece.ToY, piece.Width, piece.Height);
            way = picture.Grab.Used;
            diagnostics = picture.Grab.Diagnostics;
        }

        return new ScreenGrab(width, height, pixels, way, diagnostics is { } known
            ? known with
            {
                Request = new ScreenRect(x, y, width, height),
                DisplayCount = pieces.Count,
            }
            : null);
    }

    /// <summary>
    /// One reading out of the session for what is being read, opened again once if it cannot deliver:
    /// what a session was opened on has been closed, resized or drawn again from scratch, and a
    /// second failure is that thing's own and is reported.
    /// </summary>
    private Picture Read(SourceKey key)
    {
        try
        {
            return Source(key).Read();
        }
        catch (Exception error) when (error is CaptureFailedException or ObjectDisposedException)
        {
            Drop(key);
            return Source(key).Read();
        }
    }

    /// <summary>The one reading of a window, kept where the shape a session is named by is a handle.</summary>
    private Picture Read(long window) => Read(SourceKey.OfWindow(window));

    /// <summary>
    /// The session for one thing, opened the first time it is read and kept while it lives. A window
    /// that will not open is remembered, which is what stops a loop from paying for the same failed
    /// attempt on every look.
    /// </summary>
    private IPictureSource Source(SourceKey key)
    {
        lock (_openGate)
        {
            if (_open.TryGetValue(key, out var kept))
            {
                return kept;
            }

            if (!key.IsDisplay && _refused.Contains(key.Window))
            {
                throw new CaptureUnavailableException($"{key.Window:X} (refused earlier)");
            }
        }

        IPictureSource opened;
        try
        {
            opened = _sources.Open(key);
        }
        catch (CaptureUnavailableException)
        {
            if (!key.IsDisplay)
            {
                lock (_openGate)
                {
                    _refused.Add(key.Window);
                }
            }

            throw;
        }

        lock (_openGate)
        {
            if (_open.TryGetValue(key, out var kept))
            {
                opened.Dispose();
                return kept;
            }

            _open[key] = opened;
            return opened;
        }
    }

    private void Drop(SourceKey key)
    {
        IPictureSource? session;
        lock (_openGate)
        {
            _open.Remove(key, out session);
        }

        session?.Dispose();
    }

    /// <summary>
    /// Lets go of every session and duplication held for reuse while keeping this grabber usable.
    /// A capture that is already being read finishes first; the next one opens a fresh session.
    /// </summary>
    public void ReleaseSessions()
    {
        lock (_lifeGate)
        {
            if (_disposed)
            {
                return;
            }

            _access.EnterWriteLock();
            try
            {
                LetGo();
            }
            finally
            {
                _access.ExitWriteLock();
            }
        }
    }

    private void LetGo()
    {
        List<IPictureSource> sessions;
        lock (_openGate)
        {
            sessions = [.. _open.Values];
            _open.Clear();
        }

        foreach (var session in sessions)
        {
            session.Dispose();
        }

        if (_duplicator is not null)
        {
            _duplicator = null;
            SharedDesktopDuplicator.Give();
        }
    }

    public void Dispose()
    {
        lock (_lifeGate)
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
            _access.EnterWriteLock();
            try
            {
                LetGo();
                _sources.Dispose();
            }
            finally
            {
                _access.ExitWriteLock();
                _access.Dispose();
            }
        }
    }
}
