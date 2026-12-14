using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Localization;
using WhaleGenie.Runtime;

namespace WhaleGenie.Bridge;

/// <summary>
/// Carries a question to the prompt overlay when no editor page is available. The overlay only
/// shows and hides its window; pushing the request and matching the answer stay here, so the
/// question loses nothing when the overlay reloads and a machine without a WebView can fall back.
/// </summary>
public sealed class PromptBridge : IBridgeHandler, IUserPrompt, IDisposable
{
    private readonly SemaphoreSlim _one = new(1, 1);

    private readonly Dictionary<int, TaskCompletionSource<PromptResult>> _waiting = [];

    private IBridgeDispatcher? _server;

    private int _nextRequestId;

    private bool _disposed;

    /// <summary>The overlay that shows the card; null until the shell host created it.</summary>
    public IPromptPresenter? Presenter { get; set; }

    public bool IsAvailable => Presenter is not null && _server is not null;

    internal TimeSpan AnswerTimeout { get; set; } = TimeSpan.FromMinutes(5);

    public void Register(IBridgeDispatcher server)
    {
        _server = server;
        server.Register("prompt.respond", Respond);
        server.SurfaceGone += OnSurfaceGone;
    }

    public async Task<PromptResult> AskTextAsync(string title, string message, string defaultValue)
        => await AskAsync("text", title, message, defaultValue,
            Strings.Get("Common.Ok"), null, Strings.Get("Common.Cancel"), true, "normal");

    public async Task<PromptChoice> ChooseAsync(string title, string message, string primaryLabel,
        string? secondaryLabel = null, string? cancelLabel = null, bool defaultPrimary = true,
        string tone = "normal")
    {
        var result = await AskAsync("choice", title, message, string.Empty, primaryLabel,
            secondaryLabel, cancelLabel, defaultPrimary, tone);
        return result.Choice;
    }

    private async Task<PromptResult> AskAsync(string kind, string title, string message,
        string value, string primaryLabel, string? secondaryLabel, string? cancelLabel,
        bool defaultPrimary, string tone)
    {
        if (_server is null || Presenter is not { } presenter)
        {
            return new PromptResult(PromptChoice.Cancel, string.Empty);
        }

        await _one.WaitAsync();
        try
        {
            await presenter.ShowAsync();
            var id = _nextRequestId++;
            var answer = new TaskCompletionSource<PromptResult>(
                TaskCreationOptions.RunContinuationsAsynchronously);
            _waiting[id] = answer;
            await _server.PushAsync("prompt.request",
                new PromptRequest(id, kind, title, message, value, primaryLabel, secondaryLabel,
                    cancelLabel, defaultPrimary, tone),
                BridgePushMode.All,
                BridgeSurface.Prompt);

            var completed = await Task.WhenAny(answer.Task, Task.Delay(AnswerTimeout));
            _waiting.Remove(id);
            return completed == answer.Task
                ? await answer.Task
                : new PromptResult(PromptChoice.Cancel, string.Empty);
        }
        catch
        {
            // No page, a failed show or a bridge that went away: the caller gets the safe answer.
            return new PromptResult(PromptChoice.Cancel, string.Empty);
        }
        finally
        {
            try
            {
                await presenter.HideAsync();
            }
            catch
            {
                // The question is already answered; failing to hide it must not lose the answer.
            }

            _one.Release();
        }
    }

    private Task<object?> Respond(JsonElement parameters)
    {
        if (!parameters.TryGetProperty("requestId", out var named) || !named.TryGetInt32(out var id))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Bridge.DialogNeedsRequestId"));
        }

        var choice = Text(parameters, "choice") switch
        {
            "primary" => PromptChoice.Primary,
            "secondary" => PromptChoice.Secondary,
            _ => PromptChoice.Cancel,
        };
        var text = Text(parameters, "text") ?? string.Empty;
        if (_waiting.Remove(id, out var answer))
        {
            answer.TrySetResult(new PromptResult(choice, text));
        }

        return Task.FromResult<object?>(null);
    }

    private static string? Text(JsonElement parameters, string name)
        => parameters.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private void OnSurfaceGone(BridgeSurface surface)
    {
        if (surface != BridgeSurface.Prompt)
        {
            return;
        }

        foreach (var answer in _waiting.Values)
        {
            answer.TrySetResult(new PromptResult(PromptChoice.Cancel, string.Empty));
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

        OnSurfaceGone(BridgeSurface.Prompt);
        _one.Dispose();
    }
}

/// <summary>The one window a prompt bridge needs: show the web card, then hide it.</summary>
public interface IPromptPresenter
{
    Task ShowAsync();

    Task HideAsync();
}
