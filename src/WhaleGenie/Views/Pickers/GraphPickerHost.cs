using System;
using System.Threading.Tasks;
using Avalonia.Controls;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Editor;

namespace WhaleGenie.Views;

/// <summary>
/// Puts a desktop overlay up for one graph parameter and reports what it took. This is the only
/// place the pick command knows a window type; the bridge above it works with plain requests.
/// </summary>
internal sealed class GraphPickerHost(
    Func<Window?> owner,
    IDeviceLayer devices,
    WindowPickHostHolder windowPick) : IGraphPickerHost
{
    public async Task<GraphPickResult> PickAsync(GraphPickRequest request)
    {
        if (owner() is not { } window)
        {
            return GraphPickResult.Cancelled;
        }

        switch (request.Kind)
        {
            case GraphPickKind.Color:
                {
                    var picked = await ColorPickerWindow.PickAsync(window, devices.Screen,
                        devices.Input, devices.Hook);
                    return picked is { } colour
                        ? new GraphPickResult(true, colour.Colour.ToHex(), string.Empty, string.Empty, string.Empty)
                        : GraphPickResult.Cancelled;
                }

            case GraphPickKind.Window:
                {
                    var picked = await windowPick.PickWindowAsync();
                    if (picked is null)
                    {
                        return GraphPickResult.Cancelled;
                    }

                    var process = string.Empty;
                    var className = string.Empty;
                    try
                    {
                        process = devices.Windows.ProcessOf(picked.Handle);
                        className = devices.Windows.ClassOf(picked.Handle);
                    }
                    catch (Exception)
                    {
                        // The title still names the window when the process or class cannot be read.
                    }

                    var rule = WindowRule.From(picked, process, className);
                    return new GraphPickResult(true, string.Empty, string.Empty, picked.Title,
                        rule.ToJson().ToJsonString());
                }

            case GraphPickKind.Element:
                {
                    var picked = await ElementPickerWindow.PickAsync(window, devices.Screen,
                        devices.Hook, devices.Ui);
                    return picked is { } element
                        ? new GraphPickResult(true, string.Empty, element.Selector, element.Window, string.Empty)
                        : GraphPickResult.Cancelled;
                }

            case GraphPickKind.Browser:
                {
                    var picked = await BrowserPicker.PickAsync(devices.Browser, request.Url, request.Profile);
                    return picked.Selector.Length > 0
                        ? new GraphPickResult(true, string.Empty, picked.Selector, string.Empty, string.Empty)
                        : GraphPickResult.Cancelled;
                }

            default:
                return GraphPickResult.Cancelled;
        }
    }
}
