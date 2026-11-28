using System;
using System.Threading.Tasks;
using Avalonia.Controls;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Views;

namespace WhaleGenie.Web;

/// <summary>
/// Installs the native window picker and its shared web bubble. The frame is native; only the
/// title/detail/hint card is a prewarmed web overlay.
/// </summary>
internal sealed class WindowPickHost(Func<Window?> owner, IDeviceLayer devices,
    PickerBubbleHost bubble) : IWindowPickHost
{
    public void Warm() => bubble.Warm();

    public async Task<WindowInfo?> PickWindowAsync()
    {
        if (owner() is not { } window)
        {
            return null;
        }

        using var aside = AppWindows.StepAside(window);
        await AppWindows.SettleAsync();
        return await WindowPickWindow.PickAsync(devices.Windows, devices.Screen, devices.Hook,
            bubble);
    }
}
