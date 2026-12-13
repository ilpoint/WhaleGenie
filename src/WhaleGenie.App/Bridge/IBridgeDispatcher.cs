using System;
using System.Text.Json;
using System.Threading.Tasks;

namespace WhaleGenie.Bridge;

/// <summary>The registration and push surface a bridge handler may use.</summary>
public interface IBridgeDispatcher
{
    event Action? PageReset;

    event Action<BridgeSurface>? SurfaceGone;

    bool IsReady { get; }

    void Register(IBridgeHandler handler);

    void Register(string method, Func<JsonElement, Task<object?>> handler);

    Task PushAsync(string @event, object? payload,
        BridgePushMode mode = BridgePushMode.Latest, BridgeSurface surface = BridgeSurface.Main);

    Task PushShellsAsync(string @event, object? payload,
        BridgePushMode mode = BridgePushMode.Latest);

    Task PushAllAsync(string @event, object? payload,
        BridgePushMode mode = BridgePushMode.Latest);

    void DropPending(string @event, BridgeSurface surface = BridgeSurface.Main);
}
