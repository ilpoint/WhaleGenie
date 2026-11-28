using System;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Threading;
using WhaleGenie.Bridge;

namespace WhaleGenie.Web;

/// <summary>
/// The window a question is asked in when no editor page is in front. It is the same full-screen
/// overlay host the menu and wheel use, with a prompt route: the page draws the scrim and card, and
/// the window is deliberately activatable so a text answer can take the keyboard. There is no
/// native dialog behind it; a machine without WebView2 is told to install the runtime instead.
/// </summary>
internal sealed class PromptOverlayHost : IPromptPresenter, IDisposable
{
    private readonly BridgeServer _bridge;

    private readonly PromptBridge _prompts;

    private WebOverlayWindow? _window;

    private bool _disposed;

    internal PromptOverlayHost(BridgeServer bridge, PromptBridge prompts)
    {
        _bridge = bridge;
        _prompts = prompts;
        _prompts.Presenter = this;
    }

    public void Warm()
    {
        if (_disposed)
        {
            return;
        }

        _window ??= Create();
        _window.Warm(loadPage: true);
    }

    public async Task ShowAsync() => await Dispatcher.UIThread.InvokeAsync(Show);

    public async Task HideAsync() => await Dispatcher.UIThread.InvokeAsync(Hide);

    private void Show()
    {
        if (_disposed)
        {
            return;
        }

        _window ??= Create();
        var window = _window;
        window.EndWarm();
        window.SetNoActivate(false);
        window.SetClickThrough(false);
        window.Topmost = true;
        window.ShowActivated = true;
        PlaceOnPrimaryScreen(window);
        window.ShowOnScreen();
        window.Activate();
    }

    private void Hide() => _window?.Sleep();

    private WebOverlayWindow Create()
        => new(_bridge, BridgeSurface.Prompt, "overlay/prompt", 1, 1, topmost: true);

    private static void PlaceOnPrimaryScreen(WebOverlayWindow window)
    {
        try
        {
            var screen = window.Screens.Primary;
            if (screen is null)
            {
                return;
            }

            var scale = screen.Scaling > 0 ? screen.Scaling : 1;
            var bounds = screen.Bounds;
            window.Position = new PixelPoint(bounds.X, bounds.Y);
            window.Width = Math.Max(1, bounds.Width / scale);
            window.Height = Math.Max(1, bounds.Height / scale);
        }
        catch
        {
            // A headless session has no screens; the prompt still gets a window to report no answer.
        }
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        if (_prompts.Presenter == this)
        {
            _prompts.Presenter = null;
        }

        _window?.Close();
        _window = null;
    }
}
