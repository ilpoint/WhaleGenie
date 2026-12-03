using System.Diagnostics;
using System.Runtime.InteropServices;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Windows.Graphics;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;

namespace WhaleGenie.GraphicsCapture;

/// <summary>
/// Pictures taken through Windows Graphics Capture: the machinery that composes windows on screen is
/// asked for a window's own picture instead of the pixels where the window happens to be, so a game
/// another window is covering is read as if it were in front. The whole of a display can be read the
/// same way.
/// </summary>
/// <remarks>
/// Everything happens on one thread of this object's own, because the capture pool and the graphics
/// device behind it belong to one thread at a time, and the callers are the engine's thread and the
/// interface's. Sessions are handed out rather than kept here: who needs one and for how long is
/// <see cref="ScreenGrabber"/>'s business.
/// </remarks>
internal sealed class WindowsGraphicsCapture : IPictureSources
{
    /// <summary>
    /// Two buffers: Windows writes the next frame while the reading side may still be reading the
    /// last one. A single buffer fills after one frame and Windows then drops every new frame, which
    /// leaves a capture after a pause looking at the screen from before the pause.
    /// </summary>
    private const int FramePoolBuffers = 2;

    private readonly OneThread _thread = new("graphics capture");

    private Devices? _devices;
    private bool _unavailable;

    /// <summary>
    /// Whether this machine can read the screen this way at all. Asked once and remembered: a machine
    /// without Windows Graphics Capture is not going to grow one while a macro runs.
    /// </summary>
    public bool Available => _thread.Run(() =>
    {
        if (_unavailable)
        {
            return false;
        }

        try
        {
            return GraphicsCaptureSession.IsSupported();
        }
        catch (Exception)
        {
            _unavailable = true;
            return false;
        }
    });

    public IPictureSource Open(SourceKey key) => _thread.Run(() =>
    {
        try
        {
            var item = key.IsDisplay
                ? Interop.ForDisplay(key.Display)
                : Interop.ForWindow(new IntPtr(key.Window));
            return (IPictureSource)new OneThreadPictureSource(Session(item, key), _thread);
        }
        catch (CaptureUnavailableException)
        {
            throw;
        }
        catch (Exception error)
        {
            throw new CaptureUnavailableException(
                key.IsDisplay
                    ? $"the display at {key.Display.Left},{key.Display.Top} cannot be read this way"
                    : $"{key.Window:X} cannot be read this way",
                error);
        }
    });

    /// <summary>
    /// One session on one item: a pool of pictures the size of what is being read, the session that
    /// keeps it filling, and the reading of a frame out of it. The pool is drained as soon as frames
    /// arrive; only the newest of them is kept for the next reading.
    /// </summary>
    private WindowsCaptureSession Session(GraphicsCaptureItem item, SourceKey key)
    {
        var devices = Device();
        var pool = Direct3D11CaptureFramePool.CreateFreeThreaded(devices.Runtime,
            DirectXPixelFormat.B8G8R8A8UIntNormalized, FramePoolBuffers, item.Size);
        var session = pool.CreateCaptureSession(item);

        // The pointer is drawn into the picture the way the screen shows it: a macro aiming at what
        // is under the pointer would otherwise be aiming at a picture the pointer is missing from.
        session.IsCursorCaptureEnabled = true;
        Interop.WithoutBorder(session);

        var adapter = new WgcFramePoolAdapter(pool, devices.Runtime,
            DirectXPixelFormat.B8G8R8A8UIntNormalized, session, FramePoolBuffers);
        var spool = new FrameSpool(adapter, Stopwatch.GetTimestamp);
        spool.Start();

        // The default interval caps older Windows at about sixty frames a second. Asking for one
        // millisecond lets a high-refresh display feed the pool at its own rate; a Windows without
        // the interface keeps its default rather than failing the capture.
        adapter.TrySetMinUpdateInterval(TimeSpan.FromMilliseconds(1));

        session.StartCapture();
        return new WindowsCaptureSession(devices.Direct3D, devices.Context, spool, session, key);
    }

    /// <summary>
    /// The graphics device the pictures are drawn in, built on first use: a macro that never reads a
    /// window never builds one, and one device serves every session. It is asked for twice, because
    /// the Direct3D calls are made through one shape of it and the capture pool takes the other.
    /// </summary>
    private Devices Device()
    {
        if (_devices is { } kept)
        {
            return kept;
        }

        D3D11.D3D11CreateDevice(null, DriverType.Hardware, DeviceCreationFlags.BgraSupport,
            [FeatureLevel.Level_11_0, FeatureLevel.Level_10_1], out ID3D11Device device,
            out ID3D11DeviceContext context);
        using var dxgi = device.QueryInterface<IDXGIDevice>();
        return (_devices = new Devices(device, context, Interop.Device(dxgi))).Value;
    }

    public void Dispose()
    {
        _thread.Run(() =>
        {
            if (_devices is { } devices)
            {
                // The Windows Runtime device holds its own reference to the Direct3D device. It has
                // to be let go of here as well, or closing the Direct3D device only drops one of
                // the references and leaves the graphics device alive after the last capture.
                devices.Runtime.Dispose();
                devices.Context.Dispose();
                devices.Direct3D.Dispose();
            }

            _devices = null;
            return true;
        });

        _thread.Dispose();
    }

    /// <summary>
    /// The graphics device, in the shapes it is asked for in. The context is kept rather than fetched
    /// per reading: the one this device hands out is the device's own, and letting go of it after a
    /// reading leaves the next one holding a context that has been let go of.
    /// </summary>
    private readonly record struct Devices(ID3D11Device Direct3D, ID3D11DeviceContext Context,
        IDirect3DDevice Runtime);
}

/// <summary>
/// One open session on one window, or on the whole of one display: pictures come out of a frame
/// spool that keeps the newest frame that arrived, and the session is kept until what it reads can
/// no longer be read through it — which is what <see cref="ScreenGrabber"/> opens another one for.
/// </summary>
internal sealed class WindowsCaptureSession : IPictureSource
{
    /// <summary>
    /// How long one frame is waited for before a reading is called failed. A window that is being
    /// drawn hands a frame over within a refresh or two; one that has been shrunk hands nothing over
    /// however long it is waited for, and a macro should not spend a second of its own timeout on
    /// learning that.
    /// </summary>
    private const int FrameWaitMs = 500;

    private readonly ID3D11Device _device;
    private readonly ID3D11DeviceContext _context;
    private readonly FrameSpool _spool;
    private readonly GraphicsCaptureSession _session;
    private readonly SourceKey _key;
    private SizeInt32? _frameSize;

    public WindowsCaptureSession(ID3D11Device device, ID3D11DeviceContext context,
        FrameSpool spool, GraphicsCaptureSession session, SourceKey key)
    {
        _device = device;
        _context = context;
        _spool = spool;
        _session = session;
        _key = key;
    }

    /// <summary>
    /// One picture of the whole of what this reads, and where it sits on the screen. The newest
    /// frame that arrived is the one read; a frame that arrives at another size than the last one
    /// is a window that has just been resized, and the pool is rebuilt for that size before the
    /// picture is taken. A window's corner is worked out from the same content size, because a
    /// picture that includes the title bar and one that is only the client area start at different
    /// places.
    /// </summary>
    public Picture Read()
    {
        var started = Stopwatch.GetTimestamp();
        ICapturedFrame? captured = _spool.WaitForNewest(FrameWaitMs)
            ?? throw new CaptureFailedException("no picture came back");

        try
        {
            var size = captured.ContentSize;
            if (size.Width <= 0 || size.Height <= 0)
            {
                throw new CaptureFailedException($"nothing came back to read: {size.Width}x{size.Height}");
            }

            var recreated = false;
            if (_frameSize is { } known
                && (known.Width != size.Width || known.Height != size.Height))
            {
                captured.Dispose();
                captured = null;
                _spool.Recreate(size);
                recreated = true;
                captured = _spool.WaitForNewest(FrameWaitMs)
                    ?? throw new CaptureFailedException("no picture came back after the window changed size");
                size = captured.ContentSize;
                if (size.Width <= 0 || size.Height <= 0)
                {
                    throw new CaptureFailedException(
                        $"nothing came back to read after the resize: {size.Width}x{size.Height}");
                }
            }

            _frameSize = new SizeInt32(size.Width, size.Height);
            var surface = captured.Surface
                ?? throw new CaptureFailedException("the frame has no picture surface");
            var (pixels, rowPitch) = Copy(Interop.HeldBy(surface), size.Width, size.Height);
            var contentSize = new ScreenSize(size.Width, size.Height);
            var diagnostics = new CaptureDiagnostics(
                Request: default,
                ContentSize: contentSize,
                FrameWidth: size.Width,
                FrameHeight: size.Height,
                RowPitch: rowPitch,
                TightStride: size.Width * 4,
                Way: CaptureWay.GraphicsCapture)
            {
                BufferCount = _spool.BufferCount,
                FrameSequence = captured.Sequence,
                FrameAgeMs = (int)Stopwatch.GetElapsedTime(started).TotalMilliseconds,
                Recreated = recreated,
            };

            // A display's picture starts at that display's own corner, which is not the corner of the
            // desktop once there is more than one of them.
            if (_key.IsDisplay)
            {
                var display = new ScreenRect(_key.Display.Left, _key.Display.Top, size.Width, size.Height);
                var grab = new ScreenGrab(size.Width, size.Height, pixels, CaptureWay.GraphicsCapture,
                    diagnostics with { Request = display, ScalePercent = WindowsDesktop.ScalePercent(0) });
                return new Picture(grab, _key.Display.Left, _key.Display.Top);
            }

            // A window's picture starts at whichever of its rectangles the content size says it is.
            // The visible frame includes the title bar; the client area does not. Reading the content
            // size and then guessing the corner is what puts every look a title bar away from the truth.
            var framePlaces = WindowsDesktop.Geometry(_key.Window).Frame;
            var visible = WindowsDesktop.Visible(_key.Window);
            var client = WindowsDesktop.Content(_key.Window);
            if (!WindowCaptureGeometry.TryDerive(framePlaces, visible, client, contentSize,
                    out var origin, out _))
            {
                throw new CaptureFailedException(
                    $"{_key.Window:X} showed {size.Width}x{size.Height}, which is neither its visible frame nor its client area");
            }

            var windowGrab = new ScreenGrab(size.Width, size.Height, pixels, CaptureWay.GraphicsCapture,
                diagnostics with
                {
                    Client = new ScreenRect(client.X, client.Y, client.Width, client.Height),
                    VisibleFrame = new ScreenRect(visible.X, visible.Y, visible.Width, visible.Height),
                    ScalePercent = WindowsDesktop.ScalePercent(_key.Window),
                });
            return new Picture(windowGrab, origin.X, origin.Y);
        }
        finally
        {
            captured?.Dispose();
        }
    }

    /// <summary>
    /// The pixels of one texture out of graphics memory: four bytes to a pixel, blue first, and one
    /// row after another with no padding between them. The texture's own description is the only
    /// authority on how much memory there is; a content size larger than it is a window that has
    /// been resized under an old pool, which is refused so the caller can open a fresh session
    /// rather than read across row boundaries and hand back a smeared picture.
    /// </summary>
    private (byte[] Pixels, uint RowPitch) Copy(ID3D11Texture2D texture, int width, int height)
    {
        try
        {
            var shape = texture.Description;
            if (width > shape.Width || height > shape.Height)
            {
                throw new CaptureFailedException(
                    $"{width}x{height} does not fit the {shape.Width}x{shape.Height} surface: it has been resized");
            }

            shape.Usage = ResourceUsage.Staging;
            shape.BindFlags = BindFlags.None;
            shape.CPUAccessFlags = CpuAccessFlags.Read;
            shape.MiscFlags = ResourceOptionFlags.None;
            shape.ArraySize = 1;
            shape.MipLevels = 1;
            shape.SampleDescription = new SampleDescription(1, 0);

            using var staging = _device.CreateTexture2D(shape);
            _context.CopyResource(staging, texture);
            var mapped = _context.Map(staging, 0, MapMode.Read, Vortice.Direct3D11.MapFlags.None);
            try
            {
                return (PixelRows.CopyPacked(mapped.DataPointer, width, height, mapped.RowPitch),
                    mapped.RowPitch);
            }
            finally
            {
                _context.Unmap(staging, 0);
            }
        }
        finally
        {
            texture.Dispose();
        }
    }

    /// <summary>
    /// Lets go of the session. <c>Dispose</c> closes the pool and the session rather than only
    /// dropping the references to them: an unclosed session keeps the graphics device and the pool
    /// alive, and Windows keeps the capture border up while one is open.
    /// </summary>
    public void Dispose()
    {
        try
        {
            _session.Dispose();
        }
        catch (COMException)
        {
            // The desktop lifetime can dispose this after its owning apartment has gone. There is
            // no useful retry from another thread; dropping our references is the safe last act.
        }

        _spool.Dispose();
    }
}
