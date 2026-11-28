using System;
using System.Linq;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Threading;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Web;

/// <summary>
/// The card-sized window the frozen look is picked in. It is the same web overlay host as the
/// prompt and window picker, with the look route: the page draws the picture, the magnifier and the
/// colour rows, and the window takes the pointer and keyboard while it is open. It deliberately
/// does not cover the desktop: only the card has the frozen picture.
/// </summary>
internal sealed class LookPickOverlayHost : ILookPickPresenter, IDisposable
{
    private const double WindowWidth = 1220;

    private const double WindowHeight = 820;

    private readonly BridgeServer _bridge;

    private readonly LookPickBridge _looks;

    private readonly IDeviceLayer _devices;

    private WebOverlayWindow? _window;

    private bool _disposed;

    internal LookPickOverlayHost(BridgeServer bridge, LookPickBridge looks, IDeviceLayer devices)
    {
        _bridge = bridge;
        _looks = looks;
        _devices = devices;
        _looks.Presenter = this;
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
        PlaceOnCursorScreen(window);
        window.ShowOnScreen();
        window.Activate();
    }

    private void Hide() => _window?.Sleep();

    private WebOverlayWindow Create()
        => new(_bridge, BridgeSurface.LookPick, "overlay/look-pick", 1, 1, topmost: true);

    private void PlaceOnCursorScreen(WebOverlayWindow window)
    {
        try
        {
            var point = _devices.Screen.Cursor;
            var screen = window.Screens.All.FirstOrDefault(candidate =>
                             point.X >= candidate.Bounds.X && point.X < candidate.Bounds.Right
                             && point.Y >= candidate.Bounds.Y && point.Y < candidate.Bounds.Bottom)
                         ?? window.Screens.Primary;
            if (screen is null)
            {
                return;
            }

            var scale = screen.Scaling > 0 ? screen.Scaling : 1;
            var bounds = screen.Bounds;
            var width = Math.Min(WindowWidth, bounds.Width / scale);
            var height = Math.Min(WindowHeight, bounds.Height / scale);
            window.Width = Math.Max(1, width);
            window.Height = Math.Max(1, height);
            window.Position = new PixelPoint(
                bounds.X + (int)Math.Round((bounds.Width - width * scale) / 2),
                bounds.Y + (int)Math.Round((bounds.Height - height * scale) / 2));
        }
        catch
        {
            // A headless session has no screens; the page still reports a cancelled pick.
        }
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        if (_looks.Presenter == this)
        {
            _looks.Presenter = null;
        }

        _window?.Close();
        _window = null;
    }
}
