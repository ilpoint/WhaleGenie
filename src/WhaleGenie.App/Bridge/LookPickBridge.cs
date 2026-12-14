using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Localization;
using WhaleGenie.Runtime;
using WhaleGenie.ValueEditing;

namespace WhaleGenie.Bridge;

/// <summary>
/// Takes the frozen look from the editor to the web picker. The picture, its marks and the mode are
/// one request; the offset or the colour rows come back through the two answer methods. The page
/// never reads the screen itself, which is what lets a full-resolution screenshot be picked with
/// the same coordinates the engine used.
/// </summary>
internal sealed class LookPickBridge : IBridgeHandler, IEditorLookHost, IDisposable
{
    private readonly SemaphoreSlim _one = new(1, 1);

    private readonly Dictionary<int, TaskCompletionSource<EditorLookResult>> _waiting = [];

    private IBridgeDispatcher? _server;

    private int _nextRequestId;

    private bool _disposed;

    private EditorLookMode _mode;

    public ILookPickPresenter? Presenter { get; set; }

    internal TimeSpan AnswerTimeout { get; set; } = TimeSpan.FromMinutes(5);

    public void Register(IBridgeDispatcher server)
    {
        _server = server;
        server.Register("lookpick.confirm", Confirm);
        server.Register("lookpick.cancel", Cancel);
        server.SurfaceGone += OnSurfaceGone;
    }

    public async Task<EditorLookResult> PickLookAsync(EditorLookRequest request)
    {
        if (_server is null || Presenter is not { } presenter)
        {
            return EditorLookResult.Cancelled;
        }

        await _one.WaitAsync();
        try
        {
            var image = await Task.Run(() => DataUrl(request.Area));
            await presenter.ShowAsync();
            _mode = request.Mode;
            var id = _nextRequestId++;
            var answer = new TaskCompletionSource<EditorLookResult>(
                TaskCreationOptions.RunContinuationsAsynchronously);
            _waiting[id] = answer;
            var view = LookViewProjection.Create(request.Look, image,
                request.Area.Width, request.Area.Height,
                request.Area.Width, request.Area.Height,
                request.Origin.X, request.Origin.Y);
            await _server.PushAsync("lookpick.request",
                new LookPickRequest(id,
                    request.Mode == EditorLookMode.Offset ? "offset" : "colours",
                    view,
                    request.Entries,
                    [.. request.Variables.Select(variable => variable.Name)]),
                BridgePushMode.All,
                BridgeSurface.Workbench);

            var completed = await Task.WhenAny(answer.Task, Task.Delay(AnswerTimeout));
            _waiting.Remove(id);
            return completed == answer.Task ? await answer.Task : EditorLookResult.Cancelled;
        }
        catch
        {
            return EditorLookResult.Cancelled;
        }
        finally
        {
            try
            {
                await presenter.HideAsync();
            }
            catch
            {
                // The answer is already on its way to the editor.
            }

            _one.Release();
        }
    }

    private static string DataUrl(ImageFrame frame)
        => "data:image/png;base64," + Convert.ToBase64String(PngWriter.Encode(frame));

    private Task<object?> Confirm(JsonElement parameters)
    {
        if (!parameters.TryGetProperty("requestId", out var named) || !named.TryGetInt32(out var id))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Bridge.DialogNeedsRequestId"));
        }

        if (!_waiting.Remove(id, out var answer))
        {
            return Task.FromResult<object?>(null);
        }

        if (_mode == EditorLookMode.Offset)
        {
            // The page answers with the offset from the hit centre, not a place on the screen:
            // the action stores exactly these two numbers.
            var x = Int(parameters, "x");
            var y = Int(parameters, "y");
            answer.TrySetResult(new EditorLookResult(true, x, y, []));
            return Task.FromResult<object?>(null);
        }

        var entries = parameters.TryGetProperty("entries", out var list)
                      && list.ValueKind == JsonValueKind.Array
            ? list.EnumerateArray()
                .Where(item => item.ValueKind == JsonValueKind.String)
                .Select(item => item.GetString() ?? string.Empty)
                .Where(line => line.Length > 0)
                .ToArray()
            : [];
        answer.TrySetResult(entries.Length > 0
            ? new EditorLookResult(true, 0, 0, entries)
            : EditorLookResult.Cancelled);
        return Task.FromResult<object?>(null);
    }

    private Task<object?> Cancel(JsonElement parameters)
    {
        if (parameters.TryGetProperty("requestId", out var named) && named.TryGetInt32(out var id)
            && _waiting.Remove(id, out var answer))
        {
            answer.TrySetResult(EditorLookResult.Cancelled);
        }

        return Task.FromResult<object?>(null);
    }

    private static int Int(JsonElement parameters, string name)
        => parameters.TryGetProperty(name, out var value) && value.TryGetInt32(out var number)
            ? number
            : 0;

    private void OnSurfaceGone(BridgeSurface surface)
    {
        if (surface != BridgeSurface.Workbench)
        {
            return;
        }

        foreach (var answer in _waiting.Values)
        {
            answer.TrySetResult(EditorLookResult.Cancelled);
        }

        _waiting.Clear();
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        if (_server is not null)
        {
            _server.SurfaceGone -= OnSurfaceGone;
        }

        OnSurfaceGone(BridgeSurface.Workbench);
        _one.Dispose();
    }
}

/// <summary>The window a look picker needs: show the web card, then hide it.</summary>
public interface ILookPickPresenter
{
    Task ShowAsync();

    Task HideAsync();
}
