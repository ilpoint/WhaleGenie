using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.ValueEditing;

namespace WhaleGenie.Tests;

/// <summary>
/// The frozen look crosses as one request and comes back as an offset or as colour rows. The bridge
/// owns the wait and the image; the page only sees the picture and the marks.
/// </summary>
public class LookPickBridgeTests
{
    [Fact]
    public async Task An_offset_comes_back_as_an_offset()
    {
        var channel = new RecordingChannel();
        var server = new BridgeServer();
        var presenter = new RecordingPresenter();
        using var looks = new LookPickBridge { Presenter = presenter };
        server.Attach(BridgeSurface.Workbench, channel);
        server.Register(looks);
        await server.AcceptAsync(BridgeSurface.Workbench, """{"id":1,"method":"bridge.ready"}""");
        channel.Sent.Clear();

        var asking = looks.PickLookAsync(Request(EditorLookMode.Offset));
        await WaitForSend(channel);
        var request = JsonDocument.Parse(channel.Sent.Single()).RootElement;
        var payload = request.GetProperty("payload");
        var id = payload.GetProperty("requestId").GetInt32();
        Assert.Equal("offset", payload.GetProperty("mode").GetString());
        Assert.StartsWith("data:image/png;base64,",
            payload.GetProperty("view").GetProperty("image").GetString());

        await server.AcceptAsync(BridgeSurface.Workbench, JsonSerializer.Serialize(new
        {
            id = 2,
            method = "lookpick.confirm",
            @params = new { requestId = id, x = 12, y = 34, entries = Array.Empty<string>() },
        }));

        var answer = await asking;
        Assert.True(answer.Chosen);
        Assert.Equal(12, answer.X);
        Assert.Equal(34, answer.Y);
        Assert.Equal(1, presenter.ShowCount);
        Assert.Equal(1, presenter.HideCount);
    }

    [Fact]
    public async Task Colour_rows_come_back_to_the_editor()
    {
        var channel = new RecordingChannel();
        var server = new BridgeServer();
        using var looks = new LookPickBridge { Presenter = new RecordingPresenter() };
        server.Attach(BridgeSurface.Workbench, channel);
        server.Register(looks);
        await server.AcceptAsync(BridgeSurface.Workbench, """{"id":1,"method":"bridge.ready"}""");
        channel.Sent.Clear();

        var asking = looks.PickLookAsync(Request(EditorLookMode.Colours));
        await WaitForSend(channel);
        var request = JsonDocument.Parse(channel.Sent.Single()).RootElement;
        var id = request.GetProperty("payload").GetProperty("requestId").GetInt32();

        await server.AcceptAsync(BridgeSurface.Workbench, JsonSerializer.Serialize(new
        {
            id = 2,
            method = "lookpick.confirm",
            @params = new
            {
                requestId = id,
                x = 0,
                y = 0,
                entries = new[] { "1,2,#FF0000", "3,4,#00FF00" },
            },
        }));

        var answer = await asking;
        Assert.True(answer.Chosen);
        Assert.Equal(["1,2,#FF0000", "3,4,#00FF00"], answer.Entries);
    }

    [Fact]
    public async Task A_reloaded_page_cancels_an_open_look()
    {
        var channel = new RecordingChannel();
        var server = new BridgeServer();
        using var looks = new LookPickBridge
        {
            Presenter = new RecordingPresenter(),
            AnswerTimeout = TimeSpan.FromSeconds(5),
        };
        server.Attach(BridgeSurface.Workbench, channel);
        server.Register(looks);
        await server.AcceptAsync(BridgeSurface.Workbench, """{"id":1,"method":"bridge.ready"}""");

        var asking = looks.PickLookAsync(Request(EditorLookMode.Offset));
        server.Attach(BridgeSurface.Workbench, new RecordingChannel());

        Assert.False((await asking).Chosen);
    }

    private static async Task WaitForSend(RecordingChannel channel)
    {
        for (var attempt = 0; attempt < 200 && channel.Sent.Count == 0; attempt++)
        {
            await Task.Delay(10);
        }

        Assert.NotEmpty(channel.Sent);
    }

    private static EditorLookRequest Request(EditorLookMode mode)
    {
        var frame = new ImageFrame(1, 1, [0, 0, 255, 0]);
        var look = new StepLook
        {
            StepId = "step",
            StepType = "vision.find",
            Kind = LookKind.Template,
            Frame = frame,
            Origin = new ScreenPoint(10, 20),
            Boxes = [new LookBox(new ImageMatch(1, new ScreenPoint(30, 40),
                new ScreenSize(8, 9)), LookRole.Hit)],
            ChosenIndex = 1,
        };
        return new EditorLookRequest(mode, look, frame, new ScreenPoint(10, 20),
            new ScreenPoint(30, 40), [], []);
    }

    private sealed class RecordingPresenter : ILookPickPresenter
    {
        public int ShowCount { get; private set; }

        public int HideCount { get; private set; }

        public Task ShowAsync()
        {
            ShowCount++;
            return Task.CompletedTask;
        }

        public Task HideAsync()
        {
            HideCount++;
            return Task.CompletedTask;
        }
    }

    private sealed class RecordingChannel : IBridgeChannel
    {
        public List<string> Sent { get; } = [];

        public event Action<string>? MessageFromWeb;

        public Task SendToWebAsync(string json)
        {
            Sent.Add(json);
            return Task.CompletedTask;
        }

        public void Receive(string json) => MessageFromWeb?.Invoke(json);
    }
}
