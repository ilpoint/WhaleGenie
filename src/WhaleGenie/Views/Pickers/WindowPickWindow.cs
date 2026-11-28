using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Controls;
using Avalonia.Threading;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Localization;
using WhaleGenie.Web;

namespace WhaleGenie.Views;

/// <summary>
/// A native click-through frame around the window under the pointer. The target's middle stays
/// uncovered, so the pointer can still reach the window; the shared web bubble carries the title,
/// program and shortcut hint. The frame is native because a full-screen WebView only to draw three
/// pixels of outline is far too expensive.
/// </summary>
public sealed class WindowPickWindow : Window
{
    private const int Frame = 3;

    private static readonly HookKey Escape = KeyNames.Resolve("Esc") ?? default;
    private static readonly HookKey F1 = KeyNames.Resolve("F1") ?? default;

    private readonly IWindowDevice _windows;
    private readonly IScreenDevice _screen;
    private readonly IInputHook? _hookSource;
    private readonly PickerBubbleHost _bubble;
    private readonly DispatcherTimer _timer = new() { Interval = TimeSpan.FromMilliseconds(50) };

    private IInputHook? _hook;
    private bool _done;
    private bool _watching;
    private WindowInfo? _hovered;
    private WindowInfo? _chosen;
    private volatile Box? _frameBox;
    private ScreenPoint _lookedAt;
    private readonly HashSet<long> _ours = [];
    private readonly Dictionary<long, bool> _ownByHandle = [];

    /// <summary>The window the pointer is over, which F1 would take.</summary>
    internal WindowInfo? Hovered => _hovered;

    /// <summary>What the picker was closed with, or null when it was cancelled.</summary>
    internal WindowInfo? Chosen => _chosen;

    private WindowPickWindow(IWindowDevice windows, IScreenDevice screen, IInputHook? hook,
        PickerBubbleHost bubble)
    {
        _windows = windows;
        _screen = screen;
        _hookSource = hook;
        _bubble = bubble;

        Title = Strings.Get("WindowPick.Title");
        WindowDecorations = WindowDecorations.None;
        CanResize = false;
        ShowInTaskbar = false;
        ShowActivated = false;
        Topmost = true;
        // Native overlays read the desktop, not the theme; the red edge is a shared picker token
        // so it stays visible over both bright and dark target windows.
        ThemeBrush.Assign(this, BackgroundProperty, "PickerEdgePicked");
        Width = 200;
        Height = 160;
        _timer.Tick += (_, _) => FollowPointer();
    }

    internal static async Task<WindowInfo?> PickAsync(IWindowDevice windows,
        IScreenDevice screen, IInputHook? hook, PickerBubbleHost bubble)
    {
        var picker = new WindowPickWindow(windows, screen, hook, bubble);
        await AppWindows.ShowAndWaitAsync(picker);
        return picker.Chosen;
    }

    protected override void OnOpened(EventArgs e)
    {
        base.OnOpened(e);
        _watching = true;
        AttachHook();
        FollowPointer(force: true);
    }

    protected override void OnClosed(EventArgs e)
    {
        base.OnClosed(e);
        _done = true;
        _watching = false;
        _timer.Stop();
        DetachHook();
        _bubble.Hide();
    }

    private void FollowPointer(bool force = false)
    {
        if (_done || !_watching)
        {
            return;
        }

        var point = _screen.Cursor;
        if (!force && point.X == _lookedAt.X && point.Y == _lookedAt.Y && _hovered is not null)
        {
            return;
        }

        _lookedAt = point;
        ProbeAt(point.X, point.Y);
    }

    /// <summary>Looks at one place and keeps the window under it.</summary>
    internal void ProbeAt(int x, int y)
    {
        if (_frameBox is { } frame && OnFrame(x, y, frame, Frame))
        {
            return;
        }

        // The bubble is click-through, but WindowFromPoint can still report its topmost HWND.
        // Keep the target that was under it instead of turning the bubble into the target.
        if (_hovered is not null && _bubble.ContainsScreen(x, y))
        {
            return;
        }

        WindowInfo? found;
        try
        {
            found = _windows.At(x, y);
        }
        catch
        {
            found = null;
        }

        if (found is not null && IsOurs(found.Handle))
        {
            found = null;
        }

        _hovered = found;
        _bubble.Show(BubbleFor(found), FrameOf(found), new ScreenPoint(x, y), BubbleBounds(x, y));
        Outline(found);
    }

    private PickerBubbleState BubbleFor(WindowInfo? found)
    {
        if (found is null)
        {
            return new PickerBubbleState(Strings.Get("WindowPick.Empty"), string.Empty,
                Strings.Get("WindowPick.Confirm"));
        }

        var title = found.Title.Trim();
        var hasTitle = title.Length > 0;
        var detail = string.Empty;
        try
        {
            detail = _windows.ProcessOf(found.Handle);
        }
        catch
        {
            // A missing program name is not a reason to stop the picker.
        }

        return new PickerBubbleState(
            hasTitle ? title : Strings.Get("WindowPick.Untitled"),
            detail,
            hasTitle ? Strings.Get("WindowPick.Confirm") : Strings.Get("WindowPick.NoTitle"));
    }

    private static PixelRect? FrameOf(WindowInfo? found)
        => found is { Size: { Width: > 0, Height: > 0 } }
            ? new PixelRect(found.Location.X, found.Location.Y,
                found.Size.Width, found.Size.Height)
            : null;

    private void Confirm()
    {
        if (_hovered is not { } found)
        {
            return;
        }

        if (found.Title.Trim().Length == 0)
        {
            return;
        }

        Finish(found);
    }

    internal void Cancel() => Finish(null);

    private void Finish(WindowInfo? found)
    {
        if (_done)
        {
            return;
        }

        _done = true;
        _timer.Stop();
        DetachHook();
        _chosen = found;
        _bubble.Hide();
        Close();
    }

    private void Outline(WindowInfo? window)
    {
        if (window is null || window.Size.Width <= 0 || window.Size.Height <= 0)
        {
            _frameBox = null;
            IsVisible = false;
            return;
        }

        var scaling = RenderScaling <= 0 ? 1 : RenderScaling;
        var width = window.Size.Width + (Frame * 2);
        var height = window.Size.Height + (Frame * 2);
        var left = window.Location.X - Frame;
        var top = window.Location.Y - Frame;

        Position = new PixelPoint(left, top);
        Width = width / scaling;
        Height = height / scaling;
        _frameBox = new Box(left, top, width, height);
        IsVisible = true;
        WindowHole.Cut(this, width, height, Frame);
        RememberOurs();
    }

    private PixelRect BubbleBounds(int x, int y)
    {
        // The frame may cover the full screen; the bubble must still stay above the taskbar.
        var screen = Screens.ScreenFromPoint(new PixelPoint(x, y)) ?? Screens.Primary;
        if (screen is not null)
        {
            return screen.WorkingArea;
        }

        return ScreenBounds();
    }

    private PixelRect ScreenBounds()
    {
        var screens = Screens.All;
        if (screens.Count > 0)
        {
            var left = screens.Min(screen => screen.Bounds.X);
            var top = screens.Min(screen => screen.Bounds.Y);
            var right = screens.Max(screen => screen.Bounds.X + screen.Bounds.Width);
            var bottom = screens.Max(screen => screen.Bounds.Y + screen.Bounds.Height);
            return new PixelRect(left, top, right - left, bottom - top);
        }

        var desk = _screen.Desktop.Bounds;
        return new PixelRect(desk.Left, desk.Top, desk.Width, desk.Height);
    }

    private bool IsOurs(long handle)
    {
        if (_ours.Contains(handle))
        {
            return true;
        }

        if (_ownByHandle.TryGetValue(handle, out var known))
        {
            return known;
        }

        var mine = false;
        try
        {
            mine = _windows.ProcessIdOf(handle) == Environment.ProcessId;
        }
        catch
        {
            // An unreadable process is not ours; picking it again is safer than refusing it.
        }

        _ownByHandle[handle] = mine;
        return mine;
    }

    private void RememberOurs()
    {
        if (TryGetPlatformHandle() is { } platform && platform.Handle != IntPtr.Zero)
        {
            _ours.Add(platform.Handle.ToInt64());
        }
    }

    private void AttachHook()
    {
        try
        {
            if (_hookSource is not { } hook)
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
            // The left button belongs to the target: the frame has a hole and the user may click
            // another program or the taskbar to bring the wanted window forward. Only F1 selects.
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

    /// <summary>True when a point is on the frame's border, not in the hole left in the middle.</summary>
    internal static bool OnFrame(int x, int y, int left, int top, int width, int height, int frame)
        => width > frame * 2
           && height > frame * 2
           && x >= left && x < left + width
           && y >= top && y < top + height
           && (x < left + frame || x >= left + width - frame
                                 || y < top + frame || y >= top + height - frame);

    private static bool OnFrame(int x, int y, Box frame, int thickness)
        => OnFrame(x, y, frame.Left, frame.Top, frame.Width, frame.Height, thickness);

    private sealed record Box(int Left, int Top, int Width, int Height);
}
