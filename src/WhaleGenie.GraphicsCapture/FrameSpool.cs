using System.Diagnostics;
using WhaleGenie.Core.Devices;
using Windows.Graphics.DirectX.Direct3D11;

namespace WhaleGenie.GraphicsCapture;

/// <summary>One frame taken out of a frame pool, with the size and order it arrived in.</summary>
internal interface ICapturedFrame : IDisposable
{
    ScreenSize ContentSize { get; }

    IDirect3DSurface? Surface { get; }

    long Sequence { get; }
}

/// <summary>
/// The small surface a frame pool has to offer so the spool can be tested without Windows: take the
/// next frame that is waiting, give one back, resize the pool, subscribe to arrivals and ask for a
/// shortest interval between two frames.
/// </summary>
internal interface IFramePoolAdapter : IDisposable
{
    int BufferCount { get; }

    ICapturedFrame? TryTakeNext();

    void Release(ICapturedFrame frame);

    void Recreate(ScreenSize size);

    bool TrySetMinUpdateInterval(TimeSpan interval);

    void Subscribe(Action onFrameArrived);

    void Unsubscribe();
}

/// <summary>
/// Keeps a Windows Graphics Capture frame pool drained and hands out the newest frame it saw. A
/// pool that is full makes Windows drop the frames arriving after it, so a capture that only looks
/// when it is asked would find the frame from before its last pause still sitting there and answer
/// with it. Arrivals are therefore taken out as they happen; only the newest is kept and the older
/// one goes straight back to the pool.
/// </summary>
internal sealed class FrameSpool : IDisposable
{
    private readonly IFramePoolAdapter _pool;
    private readonly Func<long> _clock;
    private readonly object _frameLock = new();

    private ICapturedFrame? _newestFrame;
    private long _generation;
    private bool _started;
    private bool _stopped;

    public FrameSpool(IFramePoolAdapter pool, Func<long> clock)
    {
        _pool = pool;
        _clock = clock;
    }

    public int BufferCount => _pool.BufferCount;

    /// <summary>Starts taking frames out of the pool as Windows announces them.</summary>
    public void Start()
    {
        if (_started)
        {
            return;
        }

        _started = true;
        long generation;
        lock (_frameLock)
        {
            generation = ++_generation;
        }

        _pool.Subscribe(() => Arrived(generation));
    }

    /// <summary>
    /// The newest frame that has arrived, or nothing after waiting <paramref name="timeoutMs"/>.
    /// The frame returned is the caller's to dispose; no frame that was already in the pool before
    /// this call is returned, because arrivals keep replacing it.
    /// </summary>
    public ICapturedFrame? WaitForNewest(int timeoutMs)
    {
        var deadline = _clock() + Ticks(timeoutMs);
        lock (_frameLock)
        {
            while (true)
            {
                if (_newestFrame is { } frame)
                {
                    _newestFrame = null;
                    return frame;
                }

                if (_stopped)
                {
                    return null;
                }

                var remaining = deadline - _clock();
                if (remaining <= 0)
                {
                    return null;
                }

                Monitor.Wait(_frameLock, WaitMilliseconds(remaining));
            }
        }
    }

    /// <summary>
    /// Gives back the frame held for a window that has just been resized and lets the pool take on
    /// the new size. Frames still in flight from the old pool are released when the arrival handler
    /// takes them; the pool itself supplies the new size from now on.
    /// </summary>
    public void Recreate(ScreenSize size)
    {
        ICapturedFrame? old;
        lock (_frameLock)
        {
            old = _newestFrame;
            _newestFrame = null;
        }

        if (old is not null)
        {
            _pool.Release(old);
        }

        _pool.Recreate(size);
    }

    /// <summary>
    /// Stops taking frames and gives back the one held. A generation number makes frames already on
    /// their way from a stopped or replaced pool harmless: they are released instead of kept.
    /// </summary>
    public void Stop()
    {
        ICapturedFrame? newest;
        lock (_frameLock)
        {
            if (_stopped)
            {
                return;
            }

            _stopped = true;
            _generation++;
            newest = _newestFrame;
            _newestFrame = null;
            Monitor.PulseAll(_frameLock);
        }

        try
        {
            _pool.Unsubscribe();
        }
        catch (Exception)
        {
            // A pool being torn down may already have dropped its event; the frames are still
            // released below and the session is about to be closed anyway.
        }

        if (newest is not null)
        {
            _pool.Release(newest);
        }
    }

    private void Arrived(long generation)
    {
        try
        {
            while (_pool.TryTakeNext() is { } frame)
            {
                ICapturedFrame? dropped;
                lock (_frameLock)
                {
                    if (_stopped || generation != _generation)
                    {
                        dropped = frame;
                    }
                    else
                    {
                        dropped = _newestFrame;
                        _newestFrame = frame;
                        Monitor.PulseAll(_frameLock);
                    }
                }

                if (dropped is not null)
                {
                    _pool.Release(dropped);
                }
            }
        }
        catch (Exception)
        {
            // This runs on a thread Windows owns. Nothing useful can be thrown back there, and the
            // next capture will report a timeout if the pool has genuinely stopped delivering.
        }
    }

    public void Dispose()
    {
        Stop();
        _pool.Dispose();
    }

    private static long Ticks(int milliseconds)
        => milliseconds <= 0 ? 0 : (long)milliseconds * Stopwatch.Frequency / 1000;

    private static int WaitMilliseconds(long ticks)
        => (int)Math.Max(1, Math.Min(int.MaxValue, (ticks * 1000 + Stopwatch.Frequency - 1) / Stopwatch.Frequency));
}
