using System;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Threading;
using WhaleGenie.Bridge;

namespace WhaleGenie.Web;

/// <summary>
/// The window a question is asked in when no editor page is in front. It is a fixed card rather
/// than a full-screen overlay: a dialog does not need a desktop-sized WebView just to carry a
/// question and two or three buttons, and a fixed window keeps the renderer small. The page draws
/// the card; the window is deliberately activatable so a text answer can take the keyboard.
/// </summary>
/// <remarks>
/// The window is created on the first question, not at startup. An activatable warm window is not
/// click-through, so showing one off screen at startup can still leave a real rectangle covering
/// the desktop; a question is rare enough that a cold first paint is the better trade.
/// </remarks>
internal sealed class PromptOverlayHost : IPromptPresenter, IDisposable
{
    private const double PromptWidth = 520;
    private const double PromptHeight = 400;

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
        PlaceOnScreen(window);
        window.ShowOnScreen();
        window.Activate();
    }

    private void Hide() => _window?.Sleep();

    private WebOverlayWindow Create()
        => new(_bridge, BridgeSurface.Prompt, "overlay/prompt", PromptWidth, PromptHeight,
            topmost: true);

    private static void PlaceOnScreen(WebOverlayWindow window)
    {
        try
        {
            var screen = window.Screens.Primary;
            window.Width = PromptWidth;
            window.Height = PromptHeight;
            if (screen is null)
            {
                return;
            }

            var scale = screen.Scaling > 0 ? screen.Scaling : 1;
            var work = screen.WorkingArea;
            var width = (int)Math.Ceiling(PromptWidth * scale);
            var height = (int)Math.Ceiling(PromptHeight * scale);
            var x = work.X + Math.Max(0, (work.Width - width) / 2);
            var y = work.Y + Math.Max(0, (work.Height - height) / 2);
            window.Position = new PixelPoint(x, y);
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
