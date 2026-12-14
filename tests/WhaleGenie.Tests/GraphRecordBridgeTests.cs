using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Recording;
using WhaleGenie.ActionForm;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Projects;
using WhaleGenie.Runtime;
using WhaleGenie.Tests.Support;

namespace WhaleGenie.Tests;

/// <summary>
/// Recording for the graph page over the real pipe: start, the state the page polls, the stop that
/// answers with a graph the open document does not hold, and the open workflow's own options.
/// </summary>
public class GraphRecordBridgeTests
{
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

    /// <summary>The smallest recorder a recording can start on: it keeps what it is given and feeds it back.</summary>
    private sealed class FakeRecorder : IInputRecorder
    {
        public bool IsRunning { get; private set; }

        public bool IgnoreInjected { get; set; }

        public bool RecordController { get; set; }

        public string StopShortcut { get; set; } = string.Empty;

        public bool Disposed { get; private set; }

        public event Action<RecordedInput>? Captured;

        public event Action? StopRequested;

        public void Start() => IsRunning = true;

        public void Stop() => IsRunning = false;

        public void Dispose() => Disposed = true;

        public void Feed(params RecordedInput[] inputs)
            => Array.ForEach(inputs, input => Captured?.Invoke(input));

        public void AskToStop() => StopRequested?.Invoke();
    }

    private sealed class FakeSettings : IEditorSettings
    {
        public string RecordStopKey => "Ctrl+F10";

        public int InputRate => 60;

        public string MenuLauncher => string.Empty;

        public string SystemHotkey => string.Empty;
    }

    private static (BridgeServer Server, RecordingChannel Channel) Host(GraphDocumentService graphs,
        ProjectWorkspace? workspace = null, IDeviceLayer? devices = null)
    {
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, workspace, devices: devices,
            settings: new FakeSettings()));
        return (server, channel);
    }

    private static async Task<JsonElement> Call(BridgeServer server, RecordingChannel channel,
        string parameters)
    {
        var index = channel.Sent.Count;
        await server.AcceptAsync("{\"id\":" + (index + 1)
            + ",\"method\":\"graph.record\",\"params\":" + parameters + "}");
        return JsonDocument.Parse(channel.Sent[index]).RootElement;
    }

    private static void Refused(JsonElement answer, string code, string? message = null)
    {
        Assert.False(answer.GetProperty("ok").GetBoolean());
        Assert.Equal(code, answer.GetProperty("error").GetProperty("code").GetString());
        if (message is not null)
        {
            Assert.Equal(message, answer.GetProperty("error").GetProperty("message").GetString());
        }
    }

    /// <summary>A key typed and a button clicked a second later, which is two actions and a wait.</summary>
    private static readonly RecordedInput[] Typed =
    [
        RecordedInput.KeyDown("A", 0), RecordedInput.KeyUp("A", 20),
        RecordedInput.MouseDown("left", 10, 20, 1000), RecordedInput.MouseUp("left", 10, 20, 1030),
    ];

    private static MacroGraph Expected(RecordingOptions options)
        => StepsToGraph.FromSteps(RecordingTranslator.Translate(Typed, options).ToSteps());

    private static (ProjectWorkspace Workspace, MacroItem Macro) Project()
    {
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "graphed" };
        macro.Graph.Entry = "a";
        macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });
        workspace.AddMacro(macro);
        return (workspace, macro);
    }

    [Fact]
    public async Task A_start_without_a_device_layer_or_with_one_that_refuses_is_refused()
    {
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        var (server, channel) = Host(graphs);
        var (refusing, refusingChannel) = Host(graphs, null, new ChecksDevices());

        var without = await Call(server, channel, """{"kind":"start"}""");
        var refused = await Call(refusing, refusingChannel, """{"kind":"start"}""");
        var malformed = await Call(server, channel, "\"not an object\"");
        var unknown = await Call(server, channel, """{"kind":"teleport"}""");

        Refused(without, BridgeErrors.Internal, Strings.Get("Editor.RecordFailed"));
        Refused(refused, BridgeErrors.Internal, Strings.Get("Editor.RecordFailed"));
        Refused(malformed, BridgeErrors.BadArgument);
        Refused(unknown, BridgeErrors.BadArgument);
    }

    [Fact]
    public async Task A_recording_is_started_polled_and_stopped_into_a_graph_the_document_does_not_hold()
    {
        var (workspace, macro) = Project();
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var recorder = new FakeRecorder();
        var (server, channel) = Host(graphs, workspace, new ChecksDevices { Recorder = recorder });

        var started = (await Call(server, channel, """{"kind":"start"}""")).GetProperty("result");
        recorder.Feed(Typed);
        var state = (await Call(server, channel, """{"kind":"state"}""")).GetProperty("result");
        var again = (await Call(server, channel, """{"kind":"start"}""")).GetProperty("result");
        var stopped = (await Call(server, channel, """{"kind":"stop"}""")).GetProperty("result");
        var after = (await Call(server, channel, """{"kind":"state"}""")).GetProperty("result");

        Assert.True(started.GetProperty("recording").GetBoolean());
        Assert.Equal(0, started.GetProperty("captured").GetInt32());
        Assert.True(state.GetProperty("recording").GetBoolean());
        Assert.Equal(Typed.Length, state.GetProperty("captured").GetInt32());
        // A second start answers the recording that is running rather than beginning over it.
        Assert.True(again.GetProperty("recording").GetBoolean());
        Assert.Equal(Typed.Length, again.GetProperty("captured").GetInt32());
        Assert.Equal("Ctrl+F10", recorder.StopShortcut);

        var expected = Expected(new RecordingOptions());
        Assert.True(expected.Nodes.Count >= 2);
        Assert.Equal(Typed.Length, stopped.GetProperty("captured").GetInt32());
        Assert.Equal(expected.Nodes.Count, stopped.GetProperty("steps").GetInt32());
        var graph = stopped.GetProperty("graph");
        Assert.Equal(expected.Nodes.Select(node => node.Type),
            graph.GetProperty("nodes").EnumerateArray().Select(node => node.GetProperty("type").GetString()));
        Assert.Equal(expected.Nodes.Count - 1, graph.GetProperty("edges").GetArrayLength());

        // Nothing was written into the open document: the page merges the nodes itself.
        Assert.Equal("a", graphs.Current.Entry);
        Assert.False(graphs.IsDirty);
        Assert.True(recorder.Disposed);
        Assert.False(after.GetProperty("recording").GetBoolean());
    }

    [Fact]
    public async Task The_stop_shortcut_ends_the_recording_at_the_next_state()
    {
        var (workspace, macro) = Project();
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var recorder = new FakeRecorder();
        var (server, channel) = Host(graphs, workspace, new ChecksDevices { Recorder = recorder });

        await Call(server, channel, """{"kind":"start"}""");
        recorder.Feed(Typed);
        recorder.AskToStop();
        var stopped = (await Call(server, channel, """{"kind":"state"}""")).GetProperty("result");
        var after = (await Call(server, channel, """{"kind":"state"}""")).GetProperty("result");

        var expected = Expected(new RecordingOptions());
        Assert.Equal(expected.Nodes.Count, stopped.GetProperty("steps").GetInt32());
        Assert.Equal(expected.Nodes.Count,
            stopped.GetProperty("graph").GetProperty("nodes").GetArrayLength());
        Assert.False(after.GetProperty("recording").GetBoolean());
        Assert.False(recorder.IsRunning);
    }

    [Fact]
    public async Task An_option_is_written_into_the_open_workflow_and_translates_the_recording()
    {
        var (workspace, macro) = Project();
        macro.DelayScale = 2;
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var recorder = new FakeRecorder();
        var (server, channel) = Host(graphs, workspace, new ChecksDevices { Recorder = recorder });

        var before = (await Call(server, channel, """{"kind":"state"}""")).GetProperty("result");
        var moved = (await Call(server, channel,
            """{"kind":"option","field":"mouseMovement","value":"false"}""")).GetProperty("result");
        await Call(server, channel, """{"kind":"option","field":"mouseButtons","value":"false"}""");
        await Call(server, channel, """{"kind":"option","field":"gamepadButtons","value":"FALSE"}""");
        await Call(server, channel, """{"kind":"option","field":"delays","value":"true"}""");
        await Call(server, channel, """{"kind":"option","field":"ignoreDelaysBelowMs","value":"120"}""");
        var position = (await Call(server, channel,
            """{"kind":"option","field":"positionCapture","value":"1"}""")).GetProperty("result");
        var unknown = await Call(server, channel, """{"kind":"option","field":"colour","value":"red"}""");
        var missing = await Call(server, channel, """{"kind":"option","field":"delays"}""");

        await Call(server, channel, """{"kind":"start"}""");
        recorder.Feed(Typed);
        var stopped = (await Call(server, channel, """{"kind":"stop"}""")).GetProperty("result");

        // The recording wrote nothing into the document; only the options made it unsaved.
        Assert.Equal("a", graphs.Current.Entry);
        Assert.Single(graphs.Current.Nodes);
        Assert.True(graphs.IsDirty);
        Assert.True(before.GetProperty("options").GetProperty("mouseMovement").GetBoolean());
        Assert.False(moved.GetProperty("options").GetProperty("mouseMovement").GetBoolean());
        Assert.Equal(1, position.GetProperty("options").GetProperty("positionIndex").GetInt32());
        Assert.Equal(2d, position.GetProperty("options").GetProperty("delayScale").GetDouble());
        Assert.True(position.GetProperty("options").GetProperty("hasDelayScale").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(
            position.GetProperty("options").GetProperty("delayScaleDisplay").GetString()));

        Assert.False(macro.RecordMouseMovement);
        Assert.False(macro.RecordMouseButtons);
        Assert.False(macro.RecordGamepadButtons);
        Assert.True(macro.RecordDelays);
        Assert.Equal(120, macro.IgnoreDelaysBelowMs);
        Assert.Equal(MousePositionMode.SavePositionDifferences, macro.PositionCapture);
        Assert.True(graphs.IsDirty);
        Refused(unknown, BridgeErrors.BadArgument);
        Refused(missing, BridgeErrors.BadArgument);
        // The stop translates with the options the workflow has now: no pointer, no button.
        var expected = Expected(new RecordingOptions
        {
            MouseMovement = false,
            MouseButtons = false,
            GamepadButtons = false,
            IgnoreDelaysBelowMs = 120,
        });
        Assert.Equal(expected.Nodes.Count, stopped.GetProperty("steps").GetInt32());
        Assert.True(expected.Nodes.Count < Expected(new RecordingOptions()).Nodes.Count);
    }

    [Fact]
    public async Task A_loose_graph_file_records_with_the_default_options_and_takes_none()
    {
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        // A loose file opened from disk is not unsaved work; recording must leave it that way.
        graphs.MarkSaved();
        var recorder = new FakeRecorder();
        var (server, channel) = Host(graphs, null, new ChecksDevices { Recorder = recorder });

        var started = (await Call(server, channel, """{"kind":"start"}""")).GetProperty("result");
        recorder.Feed(Typed);
        var stopped = (await Call(server, channel, """{"kind":"stop"}""")).GetProperty("result");
        var refused = await Call(server, channel, """{"kind":"option","field":"delays","value":"false"}""");
        await Call(server, channel, """{"kind":"start"}""");
        var empty = (await Call(server, channel, """{"kind":"stop"}""")).GetProperty("result");

        var options = started.GetProperty("options");
        Assert.True(options.GetProperty("mouseMovement").GetBoolean());
        Assert.Equal(50, options.GetProperty("ignoreDelaysBelowMs").GetInt32());
        Assert.Equal(1d, options.GetProperty("delayScale").GetDouble());
        Assert.False(options.GetProperty("hasDelayScale").GetBoolean());
        Assert.Equal(Expected(new RecordingOptions()).Nodes.Count, stopped.GetProperty("steps").GetInt32());
        Refused(refused, BridgeErrors.BadArgument);
        Assert.False(graphs.IsDirty);

        // A recording that caught nothing is a real answer: no steps and a graph with no nodes.
        Assert.Equal(0, empty.GetProperty("captured").GetInt32());
        Assert.Equal(0, empty.GetProperty("steps").GetInt32());
        Assert.Empty(empty.GetProperty("graph").GetProperty("nodes").EnumerateArray());
    }
}
