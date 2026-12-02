using WhaleGenie.Core.Devices;
using Windows.Foundation;
using Windows.Graphics;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;

namespace WhaleGenie.GraphicsCapture;

/// <summary>
/// The real frame pool behind <see cref="FrameSpool"/>: a Windows Graphics Capture pool and the
/// session that keeps it filling. Frames are counted as they are taken so the newest one can be told
/// apart from a frame that was already waiting.
/// </summary>
internal sealed class WgcFramePoolAdapter : IFramePoolAdapter
{
    private readonly Direct3D11CaptureFramePool _pool;
    private readonly IDirect3DDevice _device;
    private readonly DirectXPixelFormat _format;
    private readonly GraphicsCaptureSession _session;
    private TypedEventHandler<Direct3D11CaptureFramePool, object>? _arrived;

    public WgcFramePoolAdapter(Direct3D11CaptureFramePool pool, IDirect3DDevice device,
        DirectXPixelFormat format, GraphicsCaptureSession session, int bufferCount)
    {
        _pool = pool;
        _device = device;
        _format = format;
        _session = session;
        BufferCount = bufferCount;
    }

    public int BufferCount { get; }

    public ICapturedFrame? TryTakeNext()
        => _pool.TryGetNextFrame() is { } frame ? new WgcCapturedFrame(frame) : null;

    public void Release(ICapturedFrame frame) => frame.Dispose();

    public void Recreate(ScreenSize size)
        => _pool.Recreate(_device, _format, BufferCount, new SizeInt32(size.Width, size.Height));

    public bool TrySetMinUpdateInterval(TimeSpan interval)
        => Interop.TrySetMinUpdateInterval(_session, interval);

    public void Subscribe(Action onFrameArrived)
    {
        _arrived = (_, _) => onFrameArrived();
        _pool.FrameArrived += _arrived;
    }

    public void Unsubscribe()
    {
        if (_arrived is { } handler)
        {
            _pool.FrameArrived -= handler;
            _arrived = null;
        }
    }

    public void Dispose()
    {
        Unsubscribe();
        _pool.Dispose();
    }

    private sealed class WgcCapturedFrame(Direct3D11CaptureFrame frame) : ICapturedFrame
    {
        private static long _next;

        public ScreenSize ContentSize
            => new(frame.ContentSize.Width, frame.ContentSize.Height);

        public IDirect3DSurface Surface => frame.Surface;

        public long Sequence { get; } = Interlocked.Increment(ref _next);

        public void Dispose() => frame.Dispose();
    }
}
