using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Runtime;

namespace WhaleGenie.Tests;

/// <summary>
/// The prompt path has to survive the two states the overlay can be in: created but not ready, and
/// answering. The card is drawn by the page; the test only sees the presenter and the wire.
/// </summary>
public class PromptBridgeTests
{
    [Fact]
    public async Task Without_a_presenter_the_question_is_cancelled()
    {
        var prompts = new PromptBridge();

        var answer = await prompts.ChooseAsync("title", "message", "yes", "no", "cancel");

        Assert.Equal(PromptChoice.Cancel, answer);
    }

    [Fact]
    public async Task A_choice_comes_back_to_the_caller()
    {
        var channel = new RecordingChannel();
        var server = new BridgeServer();
        var presenter = new RecordingPresenter();
        using var prompts = new PromptBridge { Presenter = presenter };
        server.Attach(BridgeSurface.Prompt, channel);
        server.Register(prompts);
        await server.AcceptAsync(BridgeSurface.Prompt, """{"id":1,"method":"bridge.ready"}""");
        channel.Sent.Clear();

        var asking = prompts.ChooseAsync("title", "message", "继续", "跳过", "停止");
        var request = JsonDocument.Parse(channel.Sent.Single()).RootElement;
        var payload = request.GetProperty("payload");
        var id = payload.GetProperty("requestId").GetInt32();
        Assert.Equal("choice", payload.GetProperty("kind").GetString());

        await server.AcceptAsync(BridgeSurface.Prompt, JsonSerializer.Serialize(new
        {
            id = 2,
            method = "prompt.respond",
            @params = new { requestId = id, choice = "secondary", text = "" },
        }));

        Assert.Equal(PromptChoice.Secondary, await asking);
        Assert.Equal(1, presenter.ShowCount);
        Assert.Equal(1, presenter.HideCount);
    }

    [Fact]
    public async Task A_text_answer_carries_the_typed_text()
    {
        var channel = new RecordingChannel();
        var server = new BridgeServer();
        using var prompts = new PromptBridge { Presenter = new RecordingPresenter() };
        server.Attach(BridgeSurface.Prompt, channel);
        server.Register(prompts);
        await server.AcceptAsync(BridgeSurface.Prompt, """{"id":1,"method":"bridge.ready"}""");
        channel.Sent.Clear();

        var asking = prompts.AskTextAsync("title", "message", "old");
        var request = JsonDocument.Parse(channel.Sent.Single()).RootElement;
        var payload = request.GetProperty("payload");
        var id = payload.GetProperty("requestId").GetInt32();
        Assert.Equal("text", payload.GetProperty("kind").GetString());
        Assert.Equal("old", payload.GetProperty("value").GetString());

        await server.AcceptAsync(BridgeSurface.Prompt, JsonSerializer.Serialize(new
        {
            id = 2,
            method = "prompt.respond",
            @params = new { requestId = id, choice = "primary", text = "new" },
        }));

        var answer = await asking;
        Assert.Equal(PromptChoice.Primary, answer.Choice);
        Assert.Equal("new", answer.Text);
    }

    [Fact]
    public async Task A_reloaded_prompt_page_cancels_an_open_question()
    {
        var channel = new RecordingChannel();
        var server = new BridgeServer();
        using var prompts = new PromptBridge
        {
            Presenter = new RecordingPresenter(),
            AnswerTimeout = TimeSpan.FromSeconds(5),
        };
        server.Attach(BridgeSurface.Prompt, channel);
        server.Register(prompts);
        await server.AcceptAsync(BridgeSurface.Prompt, """{"id":1,"method":"bridge.ready"}""");

        var asking = prompts.ChooseAsync("title", "message", "yes");
        server.Attach(BridgeSurface.Prompt, new RecordingChannel());

        Assert.Equal(PromptChoice.Cancel, await asking);
    }

    private sealed class RecordingPresenter : IPromptPresenter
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
