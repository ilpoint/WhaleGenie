using System.Threading.Tasks;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Bridge;

/// <summary>
/// Holds the pick host the window list asks for. The bridge is built before the main shell, while
/// the picker needs the shell's bridge and owner; the holder lets the shell install the native
/// picker and its shared web bubble once it exists, and answers null before that rather than
/// falling back to another window.
/// </summary>
public sealed class WindowPickHostHolder : IWindowPickHost
{
    public IWindowPickHost? Host { get; set; }

    public Task<WindowInfo?> PickWindowAsync()
        => Host is null ? Task.FromResult<WindowInfo?>(null) : Host.PickWindowAsync();
}
