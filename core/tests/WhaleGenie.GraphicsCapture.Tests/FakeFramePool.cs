using WhaleGenie.Core.Devices;
using Windows.Graphics.DirectX.Direct3D11;

namespace WhaleGenie.GraphicsCapture.Tests;

/// <summary>
/// A frame pool with the one rule that matters here: a full pool drops the frames arriving after
/// it instead of replacing what is already waiting. Subscribing drains it the way Windows announces
/// frames, so the spool's "keep only the newest" behaviour can be checked without a D3D device.
/// </summary>
internal sealed class FakeFramePool : IFramePoolAdapter
{
    private readonly Queue<FakeCapturedFrame> _frames = new();
    private Action? _arrived;

    public FakeFramePool(int bufferCount)
    {
        BufferCount = bufferCount;
    }

    public int BufferCount { get; }

    public int DroppedCount { get; private set; }

    public int ReleasedCount { get; private set; }

    public bool SupportsMinUpdateInterval { get; set; } = true;

    public TimeSpan? MinUpdateInterval { get; private set; }

    public ScreenSize? RecreatedSize { get; private set; }

    public FakeCapturedFrame Arrive(ScreenSize size, string id, long sequence = 0)
    {
        var frame = new FakeCapturedFrame(size, id, sequence);
        if (_arrived is { } arrived)
        {
            _frames.Enqueue(frame);
            arrived();
            return frame;
        }

        if (_frames.Count >= BufferCount)
        {
            DroppedCount++;
            frame.Dispose();
            return frame;
        }

        _frames.Enqueue(frame);
        return frame;
    }

    public ICapturedFrame? TryTakeNext()
        => _frames.Count == 0 ? null : _frames.Dequeue();

    public void Release(ICapturedFrame frame)
    {
        ReleasedCount++;
        frame.Dispose();
    }

    public void Recreate(ScreenSize size)
    {
        while (_frames.Count > 0)
        {
            Release(_frames.Dequeue());
        }

        RecreatedSize = size;
    }

    public bool TrySetMinUpdateInterval(TimeSpan interval)
    {
        MinUpdateInterval = interval;
        return SupportsMinUpdateInterval;
    }

    public void Subscribe(Action onFrameArrived) => _arrived = onFrameArrived;

    public void Unsubscribe() => _arrived = null;

    public void Dispose() => Unsubscribe();
}

internal sealed class FakeCapturedFrame(ScreenSize size, string id, long sequence = 0) : ICapturedFrame
{
    public string Id { get; } = id;

    public ScreenSize ContentSize { get; } = size;

    public IDirect3DSurface? Surface => null;

    public long Sequence { get; } = sequence;

    public bool Disposed { get; private set; }

    public void Dispose() => Disposed = true;
}
