using System;
using Avalonia;
using WhaleGenie.Bridge;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Web;

/// <summary>
/// The shared small web bubble beside a native picker. It is the only web surface in the native
/// picker path: the frame itself stays native, so opening a pick no longer creates a full-screen
/// WebView.
/// </summary>
internal sealed class PickerBubbleHost(BridgeServer bridge) : IDisposable
{
    /// <summary>The bubble card's logical size; the window is moved rather than laid out per pick.</summary>
    internal const double BubbleWidth = 440;

    internal const double BubbleHeight = 76;

    private const double Gap = 8;

    private WebOverlayWindow? _window;

    private PixelRect? _bounds;

    public void Warm()
    {
        _window ??= new WebOverlayWindow(bridge, BridgeSurface.Picker, "overlay/picker-bubble",
            BubbleWidth, BubbleHeight, topmost: true);
        _window.SetClickThrough(true);
        _window.SetNoActivate(true);
        _window.Warm(loadPage: true);
    }

    /// <summary>
    /// Places the bubble near the target (above it when possible) and publishes its text. A null
    /// target means "nothing under the pointer"; the bubble then follows the pointer.
    /// </summary>
    public void Show(PickerBubbleState state, PixelRect? target, ScreenPoint pointer,
        PixelRect screen)
    {
        Warm();
        var window = _window!;
        var scale = window.RenderScaling > 0 ? window.RenderScaling : 1;
        var width = (int)Math.Ceiling(BubbleWidth * scale);
        var height = (int)Math.Ceiling(BubbleHeight * scale);
        var gap = (int)Math.Ceiling(Gap * scale);

        int x;
        int y;
        if (target is { } frame)
        {
            x = frame.X;
            y = frame.Y - height - gap;
            if (y < screen.Y)
            {
                y = frame.Bottom + gap;
            }
        }
        else
        {
            x = pointer.X + gap;
            y = pointer.Y + gap;
        }

        x = Math.Clamp(x, screen.X, Math.Max(screen.X, screen.Right - width));
        y = Math.Clamp(y, screen.Y, Math.Max(screen.Y, screen.Bottom - height));

        window.EndWarm();
        window.SetClickThrough(true);
        window.SetNoActivate(true);
        window.Position = new PixelPoint(x, y);
        window.Width = BubbleWidth;
        window.Height = BubbleHeight;
        window.ShowOnScreen();
        _bounds = new PixelRect(x, y, width, height);
        _ = bridge.PushAsync("picker.bubble", state, BridgePushMode.Latest,
            BridgeSurface.Picker);
    }

    /// <summary>True while a screen point is over the bubble; the picker keeps its current target.</summary>
    public bool ContainsScreen(int x, int y)
        => _bounds is { } bounds
           && x >= bounds.X && y >= bounds.Y
           && x < bounds.Right && y < bounds.Bottom;

    public void Hide()
    {
        _bounds = null;
        _window?.Sleep();
    }

    public void Dispose()
    {
        _window?.Close();
        _window = null;
        _bounds = null;
    }
}
