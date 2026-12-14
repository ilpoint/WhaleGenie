using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.ActionForm;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

/// <summary>The action popup's host side: a node's form over the real pipe, and the node it confirms.</summary>
public class GraphNodeFormBridgeTests
{
    private const string DelayGraph =
        """{"entry":"n1","nodes":[{"id":"n1","type":"control.delay","x":0,"y":0,"params":{"ms":1000},"meta":{},"lists":{}}],"edges":[],"groups":[],"viewport":{"tx":0,"ty":0,"zoom":1}}""";

    private const string TwoNodes =
        """{"entry":"n1","nodes":[{"id":"n1","type":"control.delay","x":0,"y":0,"params":{"ms":1000},"meta":{},"lists":{}},{"id":"n2","type":"control.note","x":220,"y":0,"params":{"note":"hi"},"meta":{},"lists":{}}],"edges":[],"groups":[],"viewport":{"tx":0,"ty":0,"zoom":1}}""";

    private const string EmptyGraph =
        """{"entry":"","nodes":[],"edges":[],"groups":[],"viewport":{"tx":0,"ty":0,"zoom":1}}""";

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

    private static (BridgeServer Server, RecordingChannel Channel) Host(IEditorPickerHost? pickers = null)
    {
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphNodeFormBridge(new ProjectWorkspace(), pickers: pickers));
        return (server, channel);
    }

    private static async Task<JsonElement> Answer(BridgeServer server, RecordingChannel channel, string request)
    {
        await server.AcceptAsync(request);
        return JsonDocument.Parse(channel.Sent[^1]).RootElement;
    }

    [Fact]
    public async Task Opening_a_node_answers_the_form_of_its_action()
    {
        var (server, channel) = Host();

        var answer = await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{DelayGraph}}},"nodeId":"n1"}}""");

        Assert.True(answer.GetProperty("ok").GetBoolean());
        var form = answer.GetProperty("result");
        Assert.True(form.GetProperty("open").GetBoolean());
        Assert.True(form.GetProperty("isEditing").GetBoolean());
        Assert.Equal("control.delay", form.GetProperty("actionKey").GetString());
        Assert.Equal("n1", form.GetProperty("stepId").GetString());
        Assert.Contains(form.GetProperty("rows").EnumerateArray(),
            row => row.GetProperty("cells").EnumerateArray()
                .Any(cell => cell.GetProperty("name").GetString() == "ms"));
    }

    [Fact]
    public async Task A_field_edit_comes_back_in_the_confirmed_node()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{DelayGraph}}},"nodeId":"n1"}}""");

        var edited = await Answer(server, channel,
            """{"id":2,"method":"editor.action","params":{"kind":"field","name":"ms","field":"text","value":"2500"}}""");
        Assert.True(edited.GetProperty("ok").GetBoolean());

        var confirmed = await Answer(server, channel, """{"id":3,"method":"editor.actionConfirm"}""");
        Assert.True(confirmed.GetProperty("ok").GetBoolean());
        var result = confirmed.GetProperty("result");
        Assert.False(result.GetProperty("isNew").GetBoolean());
        var node = result.GetProperty("node");
        Assert.Equal("n1", node.GetProperty("id").GetString());
        Assert.Equal("control.delay", node.GetProperty("type").GetString());
        Assert.Equal("2500", node.GetProperty("params").GetProperty("ms").GetRawText().Trim('"'));
        Assert.Equal(0, result.GetProperty("feeds").GetArrayLength());
    }

    [Fact]
    public async Task Confirming_without_an_open_form_is_refused()
    {
        var (server, channel) = Host();

        var answer = await Answer(server, channel, """{"id":1,"method":"editor.actionConfirm"}""");

        Assert.False(answer.GetProperty("ok").GetBoolean());
        Assert.Equal("BadArgument", answer.GetProperty("error").GetProperty("code").GetString());
    }

    [Fact]
    public async Task Cancelling_drops_the_form()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{DelayGraph}}},"nodeId":"n1"}}""");

        var cancelled = await Answer(server, channel, """{"id":2,"method":"editor.actionCancel"}""");
        Assert.True(cancelled.GetProperty("ok").GetBoolean());

        var answer = await Answer(server, channel, """{"id":3,"method":"editor.actionConfirm"}""");
        Assert.False(answer.GetProperty("ok").GetBoolean());
    }

    [Fact]
    public async Task A_number_outside_the_range_the_catalogue_gives_cannot_be_saved()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{DelayGraph}}},"nodeId":"n1"}}""");

        var outside = await Answer(server, channel,
            """{"id":2,"method":"editor.action","params":{"kind":"field","name":"ms","field":"number","value":"999999999"}}""");
        Assert.False(outside.GetProperty("result").GetProperty("canConfirm").GetBoolean());

        var refused = await Answer(server, channel, """{"id":3,"method":"editor.actionConfirm"}""");
        Assert.False(refused.GetProperty("ok").GetBoolean());
        Assert.Equal("BadArgument", refused.GetProperty("error").GetProperty("code").GetString());

        await Answer(server, channel,
            """{"id":4,"method":"editor.action","params":{"kind":"field","name":"ms","field":"number","value":"1000"}}""");
        var confirmed = await Answer(server, channel, """{"id":5,"method":"editor.actionConfirm"}""");
        Assert.True(confirmed.GetProperty("ok").GetBoolean());
    }

    [Fact]
    public async Task Opening_another_node_replaces_the_form()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{TwoNodes}}},"nodeId":"n1"}}""");

        var second = await Answer(server, channel,
            $$$"""{"id":2,"method":"editor.actionOpen","params":{"graph":{{{TwoNodes}}},"nodeId":"n2"}}""");

        Assert.True(second.GetProperty("ok").GetBoolean());
        Assert.Equal("n2", second.GetProperty("result").GetProperty("stepId").GetString());
        Assert.Equal("control.note", second.GetProperty("result").GetProperty("actionKey").GetString());
    }

    [Fact]
    public async Task A_new_step_draft_confirms_as_a_new_node()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{EmptyGraph}}},"type":"control.note"}}""");

        var confirmed = await Answer(server, channel, """{"id":2,"method":"editor.actionConfirm"}""");

        Assert.True(confirmed.GetProperty("ok").GetBoolean());
        var result = confirmed.GetProperty("result");
        Assert.True(result.GetProperty("isNew").GetBoolean());
        Assert.Equal("control.note", result.GetProperty("node").GetProperty("type").GetString());
        Assert.True(result.GetProperty("node").GetProperty("id").GetString()!.Length > 0);
    }

    [Fact]
    public async Task A_text_field_sent_with_confirm_is_applied_before_the_step_is_built()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{EmptyGraph}}},"type":"control.note"}}""");

        var confirmed = await Answer(server, channel,
            """{"id":2,"method":"editor.actionConfirm","params":{"fields":{"note":{"text":"hello"}}}}""");

        var node = confirmed.GetProperty("result").GetProperty("node");
        Assert.Equal("hello", node.GetProperty("params").GetProperty("note").GetString());
    }

    [Fact]
    public async Task A_return_sent_with_confirm_is_applied_before_the_step_is_built()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{EmptyGraph}}},"type":"data.base64Encode"}}""");

        var confirmed = await Answer(server, channel,
            """{"id":2,"method":"editor.actionConfirm","params":{"returns":{"encoded":{"ticked":true,"name":"given"}}}}""");

        var returns = confirmed.GetProperty("result").GetProperty("node").GetProperty("params").GetProperty("returns");
        var row = returns.EnumerateArray().Single();
        Assert.Equal("encoded", row.GetProperty("key").GetString());
        Assert.Equal("given", row.GetProperty("name").GetString());
    }

    [Fact]
    public async Task Execution_settings_sent_with_confirm_are_applied_before_the_step_is_built()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{EmptyGraph}}},"type":"control.note"}}""");

        var confirmed = await Answer(server, channel,
            """{"id":2,"method":"editor.actionConfirm","params":{"meta":{"comment":{"value":"hello","unit":""}}}}""");

        var meta = confirmed.GetProperty("result").GetProperty("node").GetProperty("meta");
        Assert.Equal("hello", meta.GetProperty("comment").GetString());
    }

    [Fact]
    public async Task A_graph_that_is_not_an_object_is_refused()
    {
        var (server, channel) = Host();

        var answer = await Answer(server, channel,
            """{"id":1,"method":"editor.actionOpen","params":{"graph":"nope","nodeId":"n1"}}""");

        Assert.False(answer.GetProperty("ok").GetBoolean());
        Assert.Equal("BadArgument", answer.GetProperty("error").GetProperty("code").GetString());
    }

    private const string IfGraph =
        """{"entry":"n1","nodes":[{"id":"n1","type":"control.if","x":0,"y":0,"params":{},"meta":{},"lists":{}}],"edges":[],"groups":[],"viewport":{"tx":0,"ty":0,"zoom":1}}""";

    [Fact]
    public async Task The_key_pad_answers_its_keys()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{DelayGraph}}},"nodeId":"n1"}}""");

        var answer = await Answer(server, channel,
            """{"id":2,"method":"editor.actionKeyPad","params":{"mode":"key"}}""");

        Assert.True(answer.GetProperty("ok").GetBoolean());
        var pad = answer.GetProperty("result");
        Assert.Equal("key", pad.GetProperty("mode").GetString());
        Assert.True(pad.GetProperty("rows").GetArrayLength() > 0);
    }

    [Fact]
    public async Task The_session_actions_list_the_catalogue()
    {
        var (server, channel) = Host();

        var answer = await Answer(server, channel, """{"id":1,"method":"editor.sessionActions"}""");

        Assert.True(answer.GetProperty("ok").GetBoolean());
        var catalogue = answer.GetProperty("result");
        Assert.True(catalogue.GetProperty("actions").GetArrayLength() > 0);
        Assert.True(catalogue.GetProperty("conditionCompares").GetArrayLength() > 0);
        Assert.Equal(0, catalogue.GetProperty("publicMacros").GetArrayLength());
    }

    [Fact]
    public async Task A_value_editor_opens_on_a_text_field_and_confirm_closes_it()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{TwoNodes}}},"nodeId":"n2"}}""");

        var opened = await Answer(server, channel,
            """{"id":2,"method":"editor.value","params":{"kind":"open","step":"n2","parameter":"note"}}""");
        Assert.True(opened.GetProperty("ok").GetBoolean());
        Assert.True(opened.GetProperty("result").TryGetProperty("mode", out _));

        var confirmed = await Answer(server, channel,
            """{"id":3,"method":"editor.value","params":{"kind":"confirm"}}""");
        Assert.True(confirmed.GetProperty("ok").GetBoolean());
        Assert.True(confirmed.GetProperty("result").GetProperty("closed").GetBoolean());
    }

    [Fact]
    public async Task A_condition_row_is_added_to_the_open_form()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{IfGraph}}},"nodeId":"n1"}}""");

        var added = await Answer(server, channel,
            """{"id":2,"method":"editor.condition","params":{"kind":"rowAdd","stepId":"n1","name":"condition"}}""");

        Assert.True(added.GetProperty("ok").GetBoolean());
        Assert.Equal("control.if", added.GetProperty("result").GetProperty("actionKey").GetString());

        // The row the command added is the first node of the condition: its left side opens a
        // value editor, and a condition without that row refuses the same call.
        var side = await Answer(server, channel,
            """{"id":3,"method":"editor.value","params":{"kind":"open","step":"n1","parameter":"condition","conditionPath":[0],"conditionField":"left"}}""");
        Assert.True(side.GetProperty("ok").GetBoolean());
    }

    [Fact]
    public async Task A_command_without_an_open_form_is_refused()
    {
        var (server, channel) = Host();

        var pad = await Answer(server, channel,
            """{"id":1,"method":"editor.actionKeyPad","params":{"mode":"key"}}""");
        var value = await Answer(server, channel,
            """{"id":2,"method":"editor.value","params":{"kind":"open","step":"n1","parameter":"ms"}}""");

        Assert.False(pad.GetProperty("ok").GetBoolean());
        Assert.Equal("BadArgument", pad.GetProperty("error").GetProperty("code").GetString());
        Assert.False(value.GetProperty("ok").GetBoolean());
        Assert.Equal("BadArgument", value.GetProperty("error").GetProperty("code").GetString());
    }

    [Fact]
    public async Task A_pick_without_a_picker_host_is_refused()
    {
        var (server, channel) = Host();
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{DelayGraph}}},"nodeId":"n1"}}""");

        var answer = await Answer(server, channel,
            """{"id":2,"method":"editor.actionPick","params":{"name":"ms","mode":"point","index":-1}}""");

        Assert.False(answer.GetProperty("ok").GetBoolean());
        Assert.Equal("BadArgument", answer.GetProperty("error").GetProperty("code").GetString());
    }

    /// <summary>A picker host that answers one fixed pick and remembers what it was asked.</summary>
    private sealed class AnsweringPicker(EditorPickResult answer) : IEditorPickerHost
    {
        public EditorPickRequest? Request { get; private set; }

        public Task<EditorPickResult> PickAsync(EditorPickRequest request)
        {
            Request = request;
            return Task.FromResult(answer);
        }
    }

    private static JsonElement Cell(JsonElement form, string name)
        => form.GetProperty("rows").EnumerateArray()
            .Concat(form.GetProperty("advancedRows").EnumerateArray())
            .SelectMany(row => row.GetProperty("cells").EnumerateArray())
            .First(cell => cell.GetProperty("name").GetString() == name);

    [Fact]
    public async Task A_picker_host_writes_its_point_into_the_form_and_the_node()
    {
        var picker = new AnsweringPicker(EditorPickResult.Cancelled with { Chosen = true, X = 120, Y = 340 });
        var (server, channel) = Host(picker);
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{EmptyGraph}}},"type":"input.mouseMove"}}""");

        var picked = await Answer(server, channel,
            """{"id":2,"method":"editor.actionPick","params":{"name":"x","mode":"point","index":-1}}""");

        Assert.True(picked.GetProperty("ok").GetBoolean());
        Assert.Equal(EditorPickKind.Point, picker.Request!.Kind);
        Assert.Equal("point", picker.Request.Mode);
        var form = picked.GetProperty("result");
        Assert.Equal("120", Cell(form, "x").GetProperty("value").GetString());
        Assert.Equal("340", Cell(form, "y").GetProperty("value").GetString());

        var confirmed = await Answer(server, channel, """{"id":3,"method":"editor.actionConfirm"}""");
        Assert.True(confirmed.GetProperty("ok").GetBoolean());
        var parameters = confirmed.GetProperty("result").GetProperty("node").GetProperty("params");
        Assert.Equal("120", parameters.GetProperty("x").GetRawText().Trim('"'));
        Assert.Equal("340", parameters.GetProperty("y").GetRawText().Trim('"'));
    }

    [Fact]
    public async Task A_picker_host_writes_its_region_into_the_form_and_the_node()
    {
        var picker = new AnsweringPicker(EditorPickResult.Cancelled with
        {
            Chosen = true,
            X = 10,
            Y = 20,
            Width = 300,
            Height = 400,
        });
        var (server, channel) = Host(picker);
        await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{EmptyGraph}}},"type":"vision.capture"}}""");

        var picked = await Answer(server, channel,
            """{"id":2,"method":"editor.actionPick","params":{"name":"x","mode":"region","index":-1}}""");

        Assert.True(picked.GetProperty("ok").GetBoolean());
        Assert.Equal(EditorPickKind.Region, picker.Request!.Kind);
        Assert.Equal("region", picker.Request.Mode);
        var form = picked.GetProperty("result");
        Assert.Equal("10", Cell(form, "x").GetProperty("value").GetString());
        Assert.Equal("20", Cell(form, "y").GetProperty("value").GetString());
        Assert.Equal("300", Cell(form, "width").GetProperty("value").GetString());
        Assert.Equal("400", Cell(form, "height").GetProperty("value").GetString());

        var confirmed = await Answer(server, channel, """{"id":3,"method":"editor.actionConfirm"}""");
        Assert.True(confirmed.GetProperty("ok").GetBoolean());
        var parameters = confirmed.GetProperty("result").GetProperty("node").GetProperty("params");
        Assert.Equal("10", parameters.GetProperty("x").GetRawText().Trim('"'));
        Assert.Equal("400", parameters.GetProperty("height").GetRawText().Trim('"'));
    }

    // A window nothing typed is the one thing a `process.exists` step still needs; a data edge
    // from a found picture's match hands it one.
    private const string FedClick =
        """{"entry":"n1","nodes":[{"id":"n1","type":"vision.findImage","x":0,"y":0,"params":{"returns":[{"key":"match","name":"hit"}]},"meta":{},"lists":{}},{"id":"n2","type":"process.exists","x":220,"y":0,"params":{},"meta":{},"lists":{}}],"edges":[{"id":"x1","kind":"exec","from":{"node":"n1","port":"exec-out"},"to":{"node":"n2","port":"exec-in"}},{"id":"d1","kind":"data","from":{"node":"n1","port":"result:match"},"to":{"node":"n2","port":"param:window"}}],"groups":[],"viewport":{"tx":0,"ty":0,"zoom":1}}""";

    private const string UnfedClick =
        """{"entry":"n1","nodes":[{"id":"n1","type":"vision.findImage","x":0,"y":0,"params":{"returns":[{"key":"match","name":"hit"}]},"meta":{},"lists":{}},{"id":"n2","type":"process.exists","x":220,"y":0,"params":{},"meta":{},"lists":{}}],"edges":[{"id":"x1","kind":"exec","from":{"node":"n1","port":"exec-out"},"to":{"node":"n2","port":"exec-in"}}],"groups":[],"viewport":{"tx":0,"ty":0,"zoom":1}}""";

    [Fact]
    public async Task A_required_parameter_a_data_edge_feeds_does_not_hold_the_form_back()
    {
        var (server, channel) = Host();

        var opened = await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{FedClick}}},"nodeId":"n2"}}""");

        Assert.True(opened.GetProperty("ok").GetBoolean());
        var form = opened.GetProperty("result");
        Assert.False(Cell(form, "window").GetProperty("isMissing").GetBoolean());
        Assert.True(form.GetProperty("canConfirm").GetBoolean());

        var confirmed = await Answer(server, channel, """{"id":2,"method":"editor.actionConfirm"}""");
        Assert.True(confirmed.GetProperty("ok").GetBoolean());
    }

    [Fact]
    public async Task A_required_parameter_nothing_feeds_still_has_to_be_answered()
    {
        var (server, channel) = Host();

        var opened = await Answer(server, channel,
            $$$"""{"id":1,"method":"editor.actionOpen","params":{"graph":{{{UnfedClick}}},"nodeId":"n2"}}""");

        Assert.True(opened.GetProperty("ok").GetBoolean());
        var form = opened.GetProperty("result");
        Assert.True(Cell(form, "window").GetProperty("isMissing").GetBoolean());
        Assert.False(form.GetProperty("canConfirm").GetBoolean());
    }
}
