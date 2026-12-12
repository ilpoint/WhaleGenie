using System;
using System.Collections.Generic;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Tests;

/// <summary>The input a check was sent, written down instead of sent to the machine.</summary>
internal sealed class RecordingInput : IInputDevice
{
    /// <summary>What was sent, one line per call, in the order the calls came.</summary>
    public List<string> Done { get; } = [];

    public ScreenPoint Cursor => new(7, 9);

    public void KeyPress(string key, int holdMs) => Done.Add($"key {key} {holdMs}");

    public void KeyDown(string key) => Done.Add($"down {key}");

    public void KeyUp(string key) => Done.Add($"up {key}");

    public void Hotkey(IReadOnlyList<string> keys, int holdMs)
        => Done.Add($"hotkey {string.Join("+", keys)} {holdMs}");

    public void TypeText(string text, int intervalMs) => Done.Add($"type {text.Length} {intervalMs}");

    public void MoveMouse(int x, int y, int durationMs) => Done.Add($"move {x},{y} {durationMs}");

    public void MoveMouseAlong(IReadOnlyList<ScreenPoint> path, int durationMs)
        => Done.Add($"moveAlong {path.Count} {durationMs}");

    public void MoveMouseRelative(int dx, int dy, int durationMs)
        => Done.Add($"moveRelative {dx},{dy} {durationMs}");

    public void MouseDown(string button, int x, int y) => Done.Add($"mouseDown {button} {x},{y}");

    public void MouseUp(string button, int x, int y) => Done.Add($"mouseUp {button} {x},{y}");

    public void Click(string button, int x, int y, int clicks, int intervalMs)
        => Done.Add($"click {button} {x},{y} {clicks} {intervalMs}");

    public void Scroll(string direction, int delta, int x, int y)
        => Done.Add($"scroll {direction} {delta} {x},{y}");

    public void Drag(string button, int startX, int startY, int endX, int endY, int durationMs,
        int steps) => Done.Add($"drag {button} {startX},{startY}->{endX},{endY} {steps}");

    public void DragAlong(string button, IReadOnlyList<ScreenPoint> path, int durationMs)
        => Done.Add($"dragAlong {button} {path.Count}");
}

/// <summary>
/// A screen of one size, one pointer and one colour, that remembers the capture it was asked for:
/// the rectangle a picture was taken of is the whole question a capture tool asks.
/// </summary>
internal sealed class ChecksScreen : IScreenDevice
{
    /// <summary>The last capture request, which is what the tool really asked for.</summary>
    public ScreenCaptureRequest? Asked { get; private set; }

    public PixelColor Colour { get; set; } = new(0x12, 0x34, 0x56);

    public ScreenPoint Pointer { get; set; } = new(30, 40);

    public ScreenLayout Desktop { get; set; } = new(
        new ScreenRect(0, 0, 800, 600),
        [new ScreenDisplay(new ScreenRect(0, 0, 800, 600), true)]);

    public PixelColor PixelAt(int x, int y) => Colour;

    /// <summary>Set to make reading the pointer fail, the way a screen that has gone does.</summary>
    public bool CursorFails { get; set; }

    public ScreenPoint Cursor => CursorFails
        ? throw new DeviceUnavailableException("screen")
        : Pointer;

    public ImageFrame Capture(int x, int y, int width, int height)
        => Blank(width, height);

    public ScreenShot Capture(ScreenCaptureRequest request)
    {
        Asked = request;
        return new ScreenShot(Blank(request.Width, request.Height),
            new ScreenPoint(request.X, request.Y), request.Method);
    }

    private static ImageFrame Blank(int width, int height)
        => new(Math.Max(1, width), Math.Max(1, height),
            new byte[Math.Max(1, (long)Math.Max(1, width) * Math.Max(1, height) * 4)]);
}

/// <summary>
/// A desktop whose UI Automation names one element, or none: the picker's question is what stands
/// at a point, and everything else the device offers is none of a capture check's business.
/// </summary>
internal sealed class ElementAtUi : IUiDevice
{
    public UiElementInfo? Element { get; set; }

    public UiElementInfo? ElementAt(int x, int y) => Element;

    public bool Exists(UiQuery query, int timeoutMs) => Element is not null;

    public bool Click(UiQuery query, string button) => false;

    public bool Invoke(UiQuery query) => false;

    /// <summary>What the control says about itself; null is a control that cannot be asked.</summary>
    public UiElementFacts? Said { get; set; }

    public UiElementFacts? Facts(UiQuery query) => Said;

    public bool FocusWindow(UiQuery query) => false;

    public bool SetText(UiQuery query, string text, bool clearFirst) => false;

    public IReadOnlyList<UiElementInfo> FindAll(UiQuery query, int limit)
        => Element is null ? [] : [Element];

    public bool Select(UiQuery query, string text, int itemIndex) => false;

    public bool SetChecked(UiQuery query, bool? state) => false;

    public bool SetExpanded(UiQuery query, string action) => false;

    public bool ScrollIntoView(UiQuery query) => false;

    public UiTable ReadTable(UiQuery query, int limit) => UiTable.Empty;
}
