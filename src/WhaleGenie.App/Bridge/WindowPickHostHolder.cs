using System.Threading.Tasks;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Bridge;

/// <summary>
/// Holds the pick host the window list asks for. The bridge is built before the main shell, while
/// the picker needs the shell's bridge and owner; the holder lets the shell install the web picker
/// once it exists, and answers null before that instead of falling back to a native window.
/// </summary>
public sealed class WindowPickHostHolder : IWindowPickHost
{
    public IWindowPickHost? Host { get; set; }

    public Task<WindowInfo?> PickWindowAsync()
        => Host is null ? Task.FromResult<WindowInfo?>(null) : Host.PickWindowAsync();
}
