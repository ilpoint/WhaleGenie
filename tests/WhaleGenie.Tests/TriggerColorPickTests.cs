using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Editing;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

/// <summary>
/// A colour trigger takes its screen sample the same way a colour action does: the picker returns
/// the pixel and where it was read, and the entry keeps both. The page only supplies the trigger id.
/// </summary>
public class TriggerColorPickTests
{
    [Fact]
    public async Task A_colour_trigger_keeps_the_picked_colour_and_position()
    {
        var workspace = new ProjectWorkspace();
        workspace.AddMacro(new MacroItem { Name = "watched" });
        var server = new BridgeServer();
        var channel = new Channel();
        server.Attach(channel);
        var picker = new Picker();
        new EditorSessionBridge(new WhaleGenie.Editor.EditorDocumentService(workspace), workspace,
            pickers: picker).Register(server);

        await Call(server, channel,
            """{"id":1,"method":"editor.session","params":{"kind":"open","name":"watched"}}""");
        var added = await Call(server, channel,
            """{"id":2,"method":"editor.trigger","params":{"kind":"add","triggerKind":"Color"}}""");
        var trigger = added.GetProperty("result").GetProperty("triggers")[0];
        var triggerId = trigger.GetProperty("id").GetString()!;

        var picked = await Call(server, channel,
            "{\"id\":3,\"method\":\"editor.trigger\",\"params\":{\"kind\":\"colorPick\",\"triggerId\":\""
            + triggerId + "\"}}");
        var changed = picked.GetProperty("result").GetProperty("triggers")[0];

        Assert.Equal("#12AB34", changed.GetProperty("colorHex").GetString());
        Assert.Equal("12", changed.GetProperty("colorX").GetString());
        Assert.Equal("34", changed.GetProperty("colorY").GetString());
        Assert.Equal(EditorPickKind.Color, picker.Request!.Kind);
        Assert.Equal("color", picker.Request.Mode);
    }

    private static async Task<JsonElement> Call(BridgeServer server, Channel channel, string request)
    {
        channel.Sent.Clear();
        await server.AcceptAsync(request);
        using var document = JsonDocument.Parse(Assert.Single(channel.Sent));
        return document.RootElement.Clone();
    }

    private sealed class Picker : IEditorPickerHost
    {
        public EditorPickRequest? Request { get; private set; }

        public Task<EditorPickResult> PickAsync(EditorPickRequest request)
        {
            Request = request;
            return Task.FromResult(EditorPickResult.Cancelled with
            {
                Chosen = true,
                X = 12,
                Y = 34,
                Colour = "#12AB34",
            });
        }
    }

    private sealed class Channel : IBridgeChannel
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
