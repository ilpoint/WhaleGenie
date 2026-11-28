using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Controls;
using Avalonia.Threading;
using WhaleGenie.Bridge;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Localization;
using WhaleGenie.Views;

namespace WhaleGenie.Web;

/// <summary>
/// The web window picker: a full-screen page whose window region keeps only the frame and the
/// readout, leaving the target window itself uncovered and clickable. The page paints the frame
/// from <c>window.pick.state</c>; the pointer, F1 and Esc are read from the same shared hook the
/// native picker used, so the page never has to take the keyboard away from the target.
/// </summary>
internal sealed class WindowPickOverlayHost : IWindowPickHost, IDisposable
{
    private const int Frame = 3;

    private const double HintWidth = 440;

    private const double HintHeight = 72;

    private static readonly HookKey Escape = KeyNames.Resolve("Esc") ?? default;

    private static readonly HookKey F1 = KeyNames.Resolve("F1") ?? default;

    private readonly BridgeServer _bridge;

    private readonly IDeviceLayer _devices;

    private readonly Func<Window?> _owner;

    private readonly SemaphoreSlim _one = new(1, 1);

    private readonly DispatcherTimer _timer = new() { Interval = TimeSpan.FromMilliseconds(50) };

    private WebOverlayWindow? _overlay;

    private IInputHook? _hook;

    private TaskCompletionSource<WindowInfo?>? _answer;

    private WindowInfo? _hovered;

    private WindowPickFrame? _lastPushed;

    private ScreenPoint _lookedAt;

    private Avalonia.Platform.Screen? _screen;

    private int _originX;

    private int _originY;

    private double _scale = 1;

    private bool _disposed;

    internal WindowPickOverlayHost(BridgeServer bridge, IDeviceLayer devices, Func<Window?> owner)
    {
        _bridge = bridge;
        _devices = devices;
        _owner = owner;
        _timer.Tick += (_, _) => FollowPointer();
    }

    public void Warm()
    {
        if (_disposed)
        {
            return;
        }

        _overlay ??= Create();
        _overlay.Warm(loadPage: true);
    }

    public async Task<WindowInfo?> PickWindowAsync()
    {
        if (_disposed)
        {
            return null;
        }

        await _one.WaitAsync();
        try
        {
            return await Dispatcher.UIThread.InvokeAsync(PickOnUiAsync);
        }
        finally
        {
            _one.Release();
        }
    }

    private async Task<WindowInfo?> PickOnUiAsync()
    {
        if (_disposed)
        {
            return null;
        }

        using var aside = _owner() is { } owner ? AppWindows.StepAside(owner) : null;
        if (_owner() is not null)
        {
            await AppWindows.SettleAsync();
        }

        return await PickAsync();
    }

    private async Task<WindowInfo?> PickAsync()
    {
        _overlay ??= Create();
        var window = _overlay;
        window.EndWarm();
        window.SetNoActivate(true);
        window.SetClickThrough(false);
        window.Topmost = true;
        _lastPushed = null;
        _hovered = null;
        ShowOnScreen(window);
        Push(null);

        var answer = new TaskCompletionSource<WindowInfo?>(
            TaskCreationOptions.RunContinuationsAsynchronously);
        _answer = answer;
        AttachHook();
        FollowPointer(force: true);
        _timer.Start();

        try
        {
            return await answer.Task;
        }
        finally
        {
            _timer.Stop();
            DetachHook();
            _answer = null;
            window.Sleep();
        }
    }

    private WebOverlayWindow Create()
        => new(_bridge, BridgeSurface.Picker, "overlay/window-pick", 1, 1, topmost: true);

    private void ShowOnScreen(WebOverlayWindow window)
    {
        var scale = window.RenderScaling > 0 ? window.RenderScaling : 1;
        var screen = FindScreen(_devices.Screen.Cursor);
        if (screen is null)
        {
            window.ShowOnScreen();
            return;
        }

        _screen = screen;
        _scale = screen.Scaling > 0 ? screen.Scaling : scale;
        var bounds = screen.Bounds;
        _originX = bounds.X;
        _originY = bounds.Y;
        window.Position = new PixelPoint(bounds.X, bounds.Y);
        window.Width = Math.Max(1, bounds.Width / _scale);
        window.Height = Math.Max(1, bounds.Height / _scale);
        window.ShowOnScreen();
        ApplyRegions();
    }

    private Avalonia.Platform.Screen? FindScreen(ScreenPoint point)
    {
        try
        {
            return _overlay?.Screens.All.FirstOrDefault(screen =>
                       point.X >= screen.Bounds.X
                       && point.X < screen.Bounds.X + screen.Bounds.Width
                       && point.Y >= screen.Bounds.Y
                       && point.Y < screen.Bounds.Y + screen.Bounds.Height)
                   ?? _overlay?.Screens.Primary;
        }
        catch
        {
            return null;
        }
    }

    private void FollowPointer(bool force = false)
    {
        if (_disposed || _answer is null || _screen is null)
        {
            return;
        }

        var point = _devices.Screen.Cursor;
        if (!force && point.X == _lookedAt.X && point.Y == _lookedAt.Y && _hovered is not null)
        {
            return;
        }

        _lookedAt = point;

        // The cursor can cross to another display while the frame is up; move the web surface with
        // it so the frame still belongs to the pixels under the pointer.
        var screen = FindScreen(point);
        if (screen is not null && !ReferenceEquals(screen, _screen))
        {
            _screen = screen;
            _scale = screen.Scaling > 0 ? screen.Scaling : 1;
            var bounds = screen.Bounds;
            _originX = bounds.X;
            _originY = bounds.Y;
            if (_overlay is { } window)
            {
                window.Position = new PixelPoint(bounds.X, bounds.Y);
                window.Width = Math.Max(1, bounds.Width / _scale);
                window.Height = Math.Max(1, bounds.Height / _scale);
            }
        }

        ProbeAt(point.X, point.Y);
    }

    private void ProbeAt(int x, int y)
    {
        if (_screen is null)
        {
            return;
        }

        if (_hovered is not null && _lastPushed is { HasTarget: true } pushed)
        {
            var px = (x - _originX) / _scale;
            var py = (y - _originY) / _scale;
            var onFrame = px >= pushed.Left && px < pushed.Left + pushed.Width
                && py >= pushed.Top && py < pushed.Top + pushed.Height
                && (px < pushed.Left + Frame || px >= pushed.Left + pushed.Width - Frame
                    || py < pushed.Top + Frame || py >= pushed.Top + pushed.Height - Frame);
            var onHint = px >= pushed.HintLeft && px < pushed.HintLeft + pushed.HintWidth
                && py >= pushed.HintTop && py < pushed.HintTop + pushed.HintHeight;
            if (onFrame || onHint)
            {
                return;
            }
        }

        WindowInfo? found;
        try
        {
            found = _devices.Windows.At(x, y);
        }
        catch
        {
            found = null;
        }

        if (found is not null && (found.Size.Width <= 0 || found.Size.Height <= 0
                                  || IsOurs(found.Handle)))
        {
            found = null;
        }

        if (found?.Handle == _hovered?.Handle
            && found?.Location.X == _hovered?.Location.X
            && found?.Size.Width == _hovered?.Size.Width)
        {
            return;
        }

        _hovered = found;
        Push(found);
    }

    private void Push(WindowInfo? found)
    {
        var screenWidth = _screen is null ? 0 : _screen.Bounds.Width / _scale;
        var hintLeft = Math.Max(0, (screenWidth - HintWidth) / 2);
        var hintTop = 24d;
        if (found is null || found.Size.Width <= 0 || found.Size.Height <= 0)
        {
            var empty = new WindowPickFrame(false, 0, 0, 0, 0, hintLeft, hintTop,
                HintWidth, HintHeight, string.Empty, string.Empty, false);
            Publish(empty);
            return;
        }

        var left = (found.Location.X - _originX) / _scale - Frame;
        var top = (found.Location.Y - _originY) / _scale - Frame;
        var width = found.Size.Width / _scale + Frame * 2;
        var height = found.Size.Height / _scale + Frame * 2;
        var hintX = Math.Clamp(left, 0, Math.Max(0, screenWidth - HintWidth));
        var hintY = top - HintHeight - 8;
        if (hintY < 0)
        {
            hintY = top + height + 8;
        }

        hintY = Math.Clamp(hintY, 0, Math.Max(0, _screen!.Bounds.Height / _scale - HintHeight));

        var title = found.Title.Trim();
        var program = string.Empty;
        try
        {
            program = _devices.Windows.ProcessOf(found.Handle);
        }
        catch
        {
            // A program name is informative, not a reason to stop the picker.
        }

        var frame = new WindowPickFrame(true, left, top, width, height, hintX, hintY,
            HintWidth, HintHeight, title, program, title.Length > 0);
        Publish(frame);
    }

    private void Publish(WindowPickFrame frame)
    {
        if (_lastPushed == frame)
        {
            return;
        }

        _lastPushed = frame;
        ApplyRegions();
        _ = _bridge.PushAsync("window.pick.state", frame, BridgePushMode.Latest,
            BridgeSurface.Picker);
    }

    private void ApplyRegions()
    {
        if (_overlay is null || _screen is null)
        {
            return;
        }

        var regions = new List<PixelRect>();
        var hint = _lastPushed;
        if (hint is not null)
        {
            regions.Add(Physical(hint.HintLeft, hint.HintTop, hint.HintWidth, hint.HintHeight));
        }
        else
        {
            // Before the first probe the page is still loading; leave a small hit area so the
            // window can be shown and the WebView is allowed to finish its first navigation.
            var left = Math.Max(0, (_screen.Bounds.Width / _scale - HintWidth) / 2);
            regions.Add(Physical(left, 24, HintWidth, HintHeight));
        }

        if (hint is { HasTarget: true })
        {
            var left = Physical(hint.Left, hint.Top, hint.Width, hint.Height);
            var edge = Math.Max(1, (int)Math.Round(Frame * _scale));
            regions.Add(new PixelRect(left.X, left.Y, left.Width, edge));
            regions.Add(new PixelRect(left.X, left.Bottom - edge, left.Width, edge));
            regions.Add(new PixelRect(left.X, left.Y, edge, left.Height));
            regions.Add(new PixelRect(left.Right - edge, left.Y, edge, left.Height));
        }

        _overlay.SetWindowRegions(regions);
    }

    private PixelRect Physical(double left, double top, double width, double height)
        => new(
            (int)Math.Round(left * _scale),
            (int)Math.Round(top * _scale),
            Math.Max(1, (int)Math.Round(width * _scale)),
            Math.Max(1, (int)Math.Round(height * _scale)));

    private bool IsOurs(long handle)
    {
        try
        {
            return _devices.Windows.ProcessIdOf(handle) == Environment.ProcessId;
        }
        catch
        {
            return false;
        }
    }

    private void AttachHook()
    {
        try
        {
            if (_devices.Hook is not { } hook)
            {
                _hook = null;
                return;
            }

            hook.MouseDown += OnMouseDown;
            hook.KeyDown += OnKeyDown;
            _hook = hook;
        }
        catch
        {
            _hook = null;
        }
    }

    private void DetachHook()
    {
        if (_hook is not { } hook)
        {
            return;
        }

        hook.MouseDown -= OnMouseDown;
        hook.KeyDown -= OnKeyDown;
        _hook = null;
    }

    private void OnMouseDown(MouseHookEvent e)
    {
        if (e.Button == HookMouseButton.Right)
        {
            e.Suppress = true;
            Dispatcher.UIThread.Post(Cancel);
            return;
        }

        if (e.Button == HookMouseButton.Left)
        {
            var at = new ScreenPoint(e.X, e.Y);
            Dispatcher.UIThread.Post(() => ProbeAt(at.X, at.Y));
        }
    }

    private void OnKeyDown(KeyHookEvent e)
    {
        if (e.Key == F1)
        {
            e.Suppress = true;
            Dispatcher.UIThread.Post(Confirm);
            return;
        }

        if (e.Key == Escape)
        {
            e.Suppress = true;
            Dispatcher.UIThread.Post(Cancel);
        }
    }

    private void Confirm()
    {
        if (_hovered is not { } found || found.Title.Trim().Length == 0)
        {
            return;
        }

        Finish(found);
    }

    private void Cancel() => Finish(null);

    private void Finish(WindowInfo? found)
    {
        _answer?.TrySetResult(found);
        _answer = null;
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _timer.Stop();
        DetachHook();
        Finish(null);
        _overlay?.Close();
        _overlay = null;
        _one.Dispose();
    }
}
