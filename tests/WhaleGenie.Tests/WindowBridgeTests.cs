using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Contracts;
using WhaleGenie.Web;

namespace WhaleGenie.Tests;

/// <summary>
/// The page's resize grips name an edge; the window turns it into the frame's own hit test. The two
/// shells have separate ports, so a stretch asked for in the workbench never lands on the main
/// window, and an edge nobody named is not a resize at all.
/// </summary>
public class WindowBridgeTests
{
    private sealed class RecordingChannel : IBridgeChannel
    {
        public event Action<string>? MessageFromWeb;

        public Task SendToWebAsync(string json) => Task.CompletedTask;

        public void Receive(string json) => MessageFromWeb?.Invoke(json);
    }

    private sealed class RecordingWindow : IWindowCommands
    {
        public List<WindowEdge> Resizes { get; } = [];

        public int Drags { get; private set; }

        public void Minimize()
        {
        }

        public void ToggleMaximize()
        {
        }

        public void Close()
        {
        }

        public void TogglePin()
        {
        }

        public void BeginDrag() => Drags++;

        public void BeginResize(WindowEdge edge) => Resizes.Add(edge);

        public void SetTextInputFocused(bool focused)
        {
        }
    }

    private static (BridgeServer Server, RecordingChannel Channel) Server(
        RecordingWindow main, RecordingWindow workbench)
    {
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        new WindowBridge(() => main, () => workbench).Register(server);
        return (server, channel);
    }

    [Fact]
    public async Task Each_shell_stretches_its_own_window()
    {
        var main = new RecordingWindow();
        var workbench = new RecordingWindow();
        var (server, _) = Server(main, workbench);

        await server.AcceptAsync(
            """{"id":1,"method":"window.resize","params":{"edge":"topLeft"}}""");
        await server.AcceptAsync(
            """{"id":2,"method":"workbench.window.resize","params":{"edge":"bottom"}}""");

        Assert.Equal(new[] { WindowEdge.TopLeft }, main.Resizes);
        Assert.Equal(new[] { WindowEdge.Bottom }, workbench.Resizes);
    }

    [Fact]
    public async Task An_edge_that_is_not_one_of_the_eight_is_left_alone()
    {
        var main = new RecordingWindow();
        var workbench = new RecordingWindow();
        var (server, _) = Server(main, workbench);

        await server.AcceptAsync(
            """{"id":1,"method":"window.resize","params":{"edge":"sideways"}}""");
        await server.AcceptAsync(
            """{"id":2,"method":"window.resize","params":{}}""");

        Assert.Empty(main.Resizes);
        Assert.Empty(workbench.Resizes);
    }

    [Theory]
    [InlineData(WindowEdge.Left, 10)]
    [InlineData(WindowEdge.Right, 11)]
    [InlineData(WindowEdge.Top, 12)]
    [InlineData(WindowEdge.TopLeft, 13)]
    [InlineData(WindowEdge.TopRight, 14)]
    [InlineData(WindowEdge.Bottom, 15)]
    [InlineData(WindowEdge.BottomLeft, 16)]
    [InlineData(WindowEdge.BottomRight, 17)]
    public void Every_edge_maps_to_the_frame_hit_test(WindowEdge edge, int expected)
        => Assert.Equal(expected, WebShellWindow.HitTestFor(edge));
}
