using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Tests;

public class WindowPickHostHolderTests
{
    [Fact]
    public async Task Without_an_installed_host_the_pick_is_cancelled()
    {
        var holder = new WindowPickHostHolder();

        Assert.Null(await holder.PickWindowAsync());
    }

    [Fact]
    public async Task The_installed_host_answers_the_pick()
    {
        var window = new WindowInfo(1, "Notepad", new ScreenPoint(2, 3), new ScreenSize(400, 500),
            false, false);
        var holder = new WindowPickHostHolder { Host = new FixedHost(window) };

        Assert.Same(window, await holder.PickWindowAsync());
    }

    private sealed class FixedHost(WindowInfo window) : IWindowPickHost
    {
        public Task<WindowInfo?> PickWindowAsync() => Task.FromResult<WindowInfo?>(window);
    }
}
