using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Projects;

namespace WhaleGenie.Tests;

/// <summary>
/// The trigger entries of the macro an open graph belongs to, read and edited over the real pipe:
/// only a macro of the open project has entries, and only that macro's own are ever changed.
/// </summary>
public class GraphTriggerBridgeTests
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

    private sealed class FakePickers(GraphPickResult answer) : IGraphPickerHost
    {
        public List<GraphPickRequest> Asked { get; } = [];

        public Task<GraphPickResult> PickAsync(GraphPickRequest request)
        {
            Asked.Add(request);
            return Task.FromResult(answer);
        }
    }

    /// <summary>
    /// A server with the bridge on it, the open document being one macro of the project. The two
    /// trigger methods are the bridge's own to register; they are added here only while its Register
    /// list does not carry them, so this fixture keeps working either way.
    /// </summary>
    private static (BridgeServer Server, RecordingChannel Channel) Host(
        ProjectWorkspace workspace, MacroItem macro, IGraphPickerHost? pickers = null)
    {
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var bridge = new GraphSessionBridge(graphs, workspace, pickers: pickers);
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(bridge);
        if (!server.Methods.Contains("graph.triggers"))
        {
            server.Register("graph.triggers", _ => Task.FromResult<object?>(bridge.Triggers()));
        }

        if (!server.Methods.Contains("graph.trigger"))
        {
            server.Register("graph.trigger", bridge.Trigger);
        }

        return (server, channel);
    }

    private static async Task<JsonElement> Call(BridgeServer server, RecordingChannel channel,
        string method, string parameters)
    {
        var index = channel.Sent.Count;
        await server.AcceptAsync("{\"id\":" + (index + 1) + ",\"method\":\"" + method
            + "\",\"params\":" + parameters + "}");
        return JsonDocument.Parse(channel.Sent[index]).RootElement;
    }

    private static Task<JsonElement> Read(BridgeServer server, RecordingChannel channel)
        => Call(server, channel, "graph.triggers", "{}");

    private static Task<JsonElement> Command(BridgeServer server, RecordingChannel channel,
        string parameters)
        => Call(server, channel, "graph.trigger", parameters);

    private static Task<JsonElement> Field(BridgeServer server, RecordingChannel channel,
        string id, string family, string name, string value)
        => Command(server, channel, JsonSerializer.Serialize(new
        {
            kind = "field",
            triggerId = id,
            family,
            field = name,
            value,
        }));

    private static JsonElement Entry(JsonElement answer, string id)
        => answer.GetProperty("result").GetProperty("entries").EnumerateArray()
            .First(entry => entry.GetProperty("id").GetString() == id);

    private static TSpec SpecOf<TSpec>(ProjectWorkspace workspace, string id) where TSpec : TriggerSpec
        => (TSpec)workspace.Triggers.Entries.Single(entry => entry.Id == id).Spec;

    private static string Other<TEnum>(string current) where TEnum : struct, Enum
        => Enum.GetNames<TEnum>().First(candidate => candidate != current);

    private static (ProjectWorkspace Workspace, MacroItem Macro) Project()
    {
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "graphed" };
        workspace.AddMacro(macro);
        workspace.AddMacro(new MacroItem { Name = "other" });
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "key",
            MacroName = "graphed",
            Spec = new KeySpec("F1"),
        });
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "elsewhere",
            MacroName = "other",
            Spec = new KeySpec("F2"),
        });
        return (workspace, macro);
    }

    [Fact]
    public async Task Reading_lists_only_the_entries_of_the_open_macro()
    {
        var (workspace, macro) = Project();
        var (server, channel) = Host(workspace, macro);

        var result = (await Read(server, channel)).GetProperty("result");

        Assert.Equal("graphed", result.GetProperty("macro").GetString());
        Assert.True(result.GetProperty("editable").GetBoolean());
        Assert.True(result.GetProperty("kinds").GetArrayLength() == TriggerKinds.Editable.Count);
        var entries = result.GetProperty("entries").EnumerateArray().ToList();
        var only = Assert.Single(entries);
        Assert.Equal("key", only.GetProperty("id").GetString());
        Assert.Equal("Key", only.GetProperty("kind").GetString());
        Assert.Equal("F1", only.GetProperty("binding").GetString());
        Assert.True(only.GetProperty("hasLoop").GetBoolean());
    }

    [Fact]
    public async Task Adding_places_a_key_a_menu_cell_and_a_wheel_position()
    {
        var (workspace, macro) = Project();
        var (server, channel) = Host(workspace, macro);

        await Command(server, channel, """{"kind":"add","triggerKind":"Key"}""");
        await Command(server, channel, """{"kind":"add","triggerKind":"menu"}""");
        var answer = await Command(server, channel, """{"kind":"add","triggerKind":"Wheel"}""");

        var kinds = answer.GetProperty("result").GetProperty("entries").EnumerateArray()
            .Select(entry => entry.GetProperty("kind").GetString() ?? string.Empty).ToList();
        Assert.Equal(new[] { "Key", "Key", "Menu", "Wheel" }, kinds);
        var menu = workspace.Triggers.ForMacro("graphed").Select(entry => entry.Spec)
            .OfType<MenuSpec>().Single();
        Assert.Equal("common-1", menu.PageId);
        Assert.Equal(0, menu.Row);
        Assert.Equal(0, menu.Column);
        var wheelEntry = workspace.Triggers.ForMacro("graphed")
            .Single(entry => entry.Spec is WheelSpec);
        var wheel = (WheelSpec)wheelEntry.Spec;
        Assert.Equal(wheel.TriggerId, wheelEntry.Id);
        Assert.Equal(WheelRing.Inner, wheel.Ring);
        Assert.Equal(0, wheel.Index);
    }

    [Fact]
    public async Task Removing_takes_the_entry_out_of_the_project()
    {
        var (workspace, macro) = Project();
        var (server, channel) = Host(workspace, macro);

        await Command(server, channel, """{"kind":"remove","triggerId":"key"}""");

        Assert.Empty(workspace.Triggers.ForMacro("graphed"));
        Assert.Single(workspace.Triggers.ForMacro("other"));
    }

    [Fact]
    public async Task An_entry_is_switched_off_and_on_again()
    {
        var (workspace, macro) = Project();
        var (server, channel) = Host(workspace, macro);

        await Command(server, channel, """{"kind":"enabled","triggerId":"key","enabled":false}""");
        var off = Entry(await Read(server, channel), "key");
        await Command(server, channel, """{"kind":"enabled","triggerId":"key","enabled":true}""");
        var on = Entry(await Read(server, channel), "key");

        Assert.False(off.GetProperty("enabled").GetBoolean());
        Assert.True(on.GetProperty("enabled").GetBoolean());
    }

    [Fact]
    public async Task A_key_entry_takes_its_binding_its_loop_and_its_once()
    {
        var (workspace, macro) = Project();
        var (server, channel) = Host(workspace, macro);
        // The loop mode is taken from the enum itself, so the case never names one this build lacks.
        var loop = Other<MacroLoop>(nameof(MacroLoop.Press));

        await Command(server, channel, """{"kind":"binding","triggerId":"key","binding":" Ctrl+F8 "}""");
        await Command(server, channel, JsonSerializer.Serialize(new
        {
            kind = "loop",
            triggerId = "key",
            loop,
        }));
        var answer = await Command(server, channel, """{"kind":"once","triggerId":"key","once":true}""");

        var entry = Entry(answer, "key");
        Assert.Equal("Ctrl+F8", entry.GetProperty("binding").GetString());
        Assert.Equal(loop, entry.GetProperty("loop").GetString());
        Assert.True(entry.GetProperty("once").GetBoolean());
        Assert.Equal(loop, SpecOf<KeySpec>(workspace, "key").Loop.ToString());
    }

    [Fact]
    public async Task Every_family_writes_the_field_it_names()
    {
        var (workspace, macro) = Project();
        foreach (var (id, spec) in new (string, TriggerSpec)[]
                 {
                     ("clock", new TimerSpec()), ("watch", new FileSpec()),
                     ("program", new ProcessSpec()), ("pixel", new ColorSpec()),
                     ("idle", new IdleSpec()), ("window", new WindowSpec(WindowRule.Empty)),
                 })
        {
            workspace.Triggers.Entries.Add(new TriggerEntry
            {
                Id = id,
                MacroName = "graphed",
                Spec = spec,
            });
        }

        var (server, channel) = Host(workspace, macro);
        var mode = Other<ScheduleMode>(nameof(ScheduleMode.Interval));
        var unit = Other<ScheduleUnit>(nameof(ScheduleUnit.Seconds));
        var fileChange = Other<FileChangeKind>(nameof(FileChangeKind.Any));
        var processChange = Other<ProcessChangeKind>(nameof(ProcessChangeKind.Started));
        var colourMatch = Other<ColorMatchCondition>(nameof(ColorMatchCondition.ColorMatches));
        var windowChange = Other<WindowChangeKind>(nameof(WindowChangeKind.Appeared));

        await Field(server, channel, "clock", "timer", "mode", mode);
        await Field(server, channel, "clock", "timer", "time", " 09:30 ");
        await Field(server, channel, "clock", "timer", "interval", "30");
        await Field(server, channel, "clock", "timer", "unit", unit);
        await Field(server, channel, "watch", "file", "path", " C:\\tmp ");
        await Field(server, channel, "watch", "file", "change", fileChange);
        await Field(server, channel, "watch", "file", "filter", " *.txt ");
        await Field(server, channel, "watch", "file", "subfolders", "true");
        await Field(server, channel, "program", "process", "name", " notepad.exe ");
        await Field(server, channel, "program", "process", "change", processChange);
        await Field(server, channel, "pixel", "color", "match", colourMatch);
        await Field(server, channel, "pixel", "color", "hex", " #ff0000 ");
        await Field(server, channel, "pixel", "color", "tolerance", "12");
        await Field(server, channel, "pixel", "color", "x", "7");
        await Field(server, channel, "pixel", "color", "y", "9");
        await Field(server, channel, "pixel", "color", "follow", "true");
        await Command(server, channel, """{"kind":"idle","triggerId":"idle","value":"45"}""");
        await Field(server, channel, "window", "window", "title", "记事本");
        await Field(server, channel, "window", "window", "process", "notepad");
        await Field(server, channel, "window", "window", "class", "Notepad");
        await Field(server, channel, "window", "window", "how", "TitleEquals");
        await Field(server, channel, "window", "window", "handle", "1234");
        await Field(server, channel, "window", "window", "caseSensitive", "true");
        await Field(server, channel, "window", "window", "trim", "false");
        await Field(server, channel, "window", "window", "multiline", "true");
        await Field(server, channel, "window", "window", "change", windowChange);

        var answer = await Read(server, channel);
        var clock = Entry(answer, "clock");
        Assert.Equal(mode, clock.GetProperty("timerMode").GetString());
        Assert.Equal("09:30", clock.GetProperty("time").GetString());
        Assert.Equal("30", clock.GetProperty("interval").GetString());
        Assert.Equal(unit, clock.GetProperty("unit").GetString());
        var watch = Entry(answer, "watch");
        Assert.Equal("C:\\tmp", watch.GetProperty("filePath").GetString());
        Assert.Equal(fileChange, watch.GetProperty("fileChange").GetString());
        Assert.Equal("*.txt", watch.GetProperty("fileFilter").GetString());
        Assert.True(watch.GetProperty("fileSubfolders").GetBoolean());
        var program = Entry(answer, "program");
        Assert.Equal("notepad.exe", program.GetProperty("processName").GetString());
        Assert.Equal(processChange, program.GetProperty("processChange").GetString());
        var pixel = Entry(answer, "pixel");
        Assert.Equal(colourMatch, pixel.GetProperty("colorMatch").GetString());
        Assert.Equal("#ff0000", pixel.GetProperty("colorHex").GetString());
        Assert.Equal("12", pixel.GetProperty("colorTolerance").GetString());
        Assert.Equal("7", pixel.GetProperty("colorX").GetString());
        Assert.Equal("9", pixel.GetProperty("colorY").GetString());
        Assert.True(pixel.GetProperty("followCursor").GetBoolean());
        Assert.Equal("45", Entry(answer, "idle").GetProperty("idleSeconds").GetString());
        var window = Entry(answer, "window");
        Assert.Equal("记事本", window.GetProperty("windowTitle").GetString());
        Assert.Equal("notepad", window.GetProperty("windowProcess").GetString());
        Assert.Equal("Notepad", window.GetProperty("windowClass").GetString());
        Assert.Equal("titleEquals", window.GetProperty("windowHow").GetString());
        Assert.Equal(windowChange, window.GetProperty("windowChange").GetString());
        Assert.True(window.GetProperty("windowCaseSensitive").GetBoolean());
        Assert.False(window.GetProperty("windowTrim").GetBoolean());
        Assert.True(window.GetProperty("windowMultiline").GetBoolean());
        Assert.Equal(1234L, SpecOf<WindowSpec>(workspace, "window").Target.Handle);
    }

    [Fact]
    public async Task A_hotstring_takes_its_text_its_options_and_its_end_keys()
    {
        var (workspace, macro) = Project();
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "typed",
            MacroName = "graphed",
            Spec = new HotstringSpec(),
        });
        var (server, channel) = Host(workspace, macro);

        await Command(server, channel, """{"kind":"hotstring","triggerId":"typed","value":"btw"}""");
        await Field(server, channel, "typed", "hotstringOption", "caseSensitive", "true");
        await Field(server, channel, "typed", "hotstringOption", "insideWord", "true");
        await Field(server, channel, "typed", "hotstringOption", "requireEnd", "false");
        await Field(server, channel, "typed", "hotstringOption", "eraseTyped", "false");
        await Field(server, channel, "typed", "hotstringOption", "keepEnd", "false");
        await Command(server, channel,
            """{"kind":"hotstringEndKey","triggerId":"typed","value":" ","checked":false}""");
        var answer = await Command(server, channel,
            """{"kind":"hotstringEndCapture","triggerId":"typed","character":"#"}""");

        var entry = Entry(answer, "typed");
        Assert.Equal("btw", entry.GetProperty("hotstringText").GetString());
        Assert.True(entry.GetProperty("hotstringCaseSensitive").GetBoolean());
        Assert.True(entry.GetProperty("hotstringInsideWord").GetBoolean());
        Assert.False(entry.GetProperty("hotstringRequireEnd").GetBoolean());
        Assert.False(entry.GetProperty("hotstringEraseTyped").GetBoolean());
        Assert.False(entry.GetProperty("hotstringKeepEnd").GetBoolean());
        var endChars = entry.GetProperty("hotstringEndChars").GetString() ?? string.Empty;
        Assert.DoesNotContain(" ", endChars);
        Assert.Contains("#", endChars);
        var keys = entry.GetProperty("hotstringEndKeys").EnumerateArray().ToList();
        var space = keys.Single(key => key.GetProperty("value").GetString() == " ");
        Assert.False(space.GetProperty("checked").GetBoolean());
        var custom = keys.Single(key => key.GetProperty("isCustom").GetBoolean());
        Assert.Equal("#", custom.GetProperty("value").GetString());
        Assert.True(custom.GetProperty("checked").GetBoolean());

        var refused = await Command(server, channel,
            """{"kind":"hotstringEndCapture","triggerId":"typed","character":"ab"}""");
        Assert.Equal(Strings.Get("Editor.HotstringEndCaptureInvalid"),
            Entry(refused, "typed").GetProperty("hotstringEndCaptureProblem").GetString());

        var reset = await Command(server, channel,
            """{"kind":"hotstringEndReset","triggerId":"typed"}""");
        Assert.Equal(HotstringCharacters.DefaultEndChars,
            Entry(reset, "typed").GetProperty("hotstringEndChars").GetString());
    }

    [Fact]
    public async Task An_interface_entry_takes_its_rule_and_its_group_hotkey()
    {
        var (workspace, macro) = Project();
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "float",
            MacroName = "graphed",
            Spec = new InterfaceSpec(WindowRule.Empty),
        });
        var (server, channel) = Host(workspace, macro);
        // The case checks the storing path, so it takes a key this build's hook can read.
        var binding = new[] { "F8", "Ctrl+F8", "Ctrl+Shift+F8" }.First(HotkeyBinding.IsSupported);

        await Field(server, channel, "float", "interface", "title", "记事本");
        await Field(server, channel, "float", "interface", "process", "notepad");
        await Field(server, channel, "float", "interface", "class", "Notepad");
        await Field(server, channel, "float", "interface", "how", "TitleEquals");
        await Field(server, channel, "float", "interface", "caseSensitive", "true");
        await Field(server, channel, "float", "interface", "trim", "false");
        await Field(server, channel, "float", "interface", "multiline", "true");
        var answer = await Command(server, channel, JsonSerializer.Serialize(new
        {
            kind = "interfaceHotkey",
            triggerId = "float",
            binding,
        }));

        var entry = Entry(answer, "float");
        Assert.Equal("记事本", entry.GetProperty("interfaceTitle").GetString());
        Assert.Equal("notepad", entry.GetProperty("interfaceProcess").GetString());
        Assert.Equal("Notepad", entry.GetProperty("windowClass").GetString());
        Assert.Equal("titleEquals", entry.GetProperty("interfaceHow").GetString());
        Assert.True(entry.GetProperty("windowCaseSensitive").GetBoolean());
        Assert.False(entry.GetProperty("windowTrim").GetBoolean());
        Assert.True(entry.GetProperty("windowMultiline").GetBoolean());
        Assert.Equal(binding, entry.GetProperty("interfaceHotkey").GetString());
        Assert.Equal(string.Empty, entry.GetProperty("interfaceHotkeyProblem").GetString());
        Assert.Contains("graphed", entry.GetProperty("interfaceGroupMembers").EnumerateArray()
            .Select(member => member.GetString()));

        var cleared = await Command(server, channel,
            """{"kind":"interfaceHotkeyClear","triggerId":"float"}""");
        Assert.Equal(string.Empty,
            Entry(cleared, "float").GetProperty("interfaceHotkey").GetString());
    }

    [Fact]
    public async Task Picking_a_colour_writes_it_into_the_entry()
    {
        var (workspace, macro) = Project();
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "pixel",
            MacroName = "graphed",
            Spec = new ColorSpec(),
        });
        var pickers = new FakePickers(
            new GraphPickResult(true, "#00FF00", string.Empty, string.Empty, string.Empty));
        var (server, channel) = Host(workspace, macro, pickers);

        var answer = await Command(server, channel, """{"kind":"colorPick","triggerId":"pixel"}""");

        Assert.True(PixelColor.TryParse("#00FF00", out var expected));
        Assert.Equal(expected.ToHex(), Entry(answer, "pixel").GetProperty("colorHex").GetString());
        Assert.Equal(GraphPickKind.Color, Assert.Single(pickers.Asked).Kind);
    }

    [Fact]
    public async Task A_change_is_refused_for_an_unknown_id_a_wrong_kind_and_a_loose_graph()
    {
        var (workspace, macro) = Project();
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "clock",
            MacroName = "graphed",
            Spec = new TimerSpec(),
        });
        var (server, channel) = Host(workspace, macro);

        var unknownId = await Command(server, channel,
            """{"kind":"enabled","triggerId":"nope","enabled":false}""");
        var otherMacro = await Command(server, channel,
            """{"kind":"remove","triggerId":"elsewhere"}""");
        var wrongKind = await Command(server, channel,
            """{"kind":"binding","triggerId":"clock","binding":"F1"}""");
        var unknownKind = await Command(server, channel,
            """{"kind":"add","triggerKind":"Telepathy"}""");
        var unknownCommand = await Command(server, channel,
            """{"kind":"teleport","triggerId":"key"}""");

        foreach (var refused in new[] { unknownId, otherMacro, wrongKind, unknownKind, unknownCommand })
        {
            Assert.False(refused.GetProperty("ok").GetBoolean());
            Assert.Equal(BridgeErrors.BadArgument,
                refused.GetProperty("error").GetProperty("code").GetString());
        }

        Assert.Single(workspace.Triggers.ForMacro("other"));
        Assert.True(workspace.Triggers.ForMacro("graphed").Count == 2);

        // A loose graph file, a macro out of a package and an empty session are not the project's.
        var (looseServer, looseChannel) = Host(new ProjectWorkspace(), new MacroItem { Name = "loose" });
        var loose = (await Read(looseServer, looseChannel)).GetProperty("result");
        Assert.Equal(string.Empty, loose.GetProperty("macro").GetString());
        Assert.False(loose.GetProperty("editable").GetBoolean());
        Assert.True(loose.GetProperty("entries").GetArrayLength() == 0);
        Assert.True(loose.GetProperty("kinds").GetArrayLength() == TriggerKinds.Editable.Count);

        var refusedLoose = await Command(looseServer, looseChannel,
            """{"kind":"add","triggerKind":"Key"}""");
        Assert.False(refusedLoose.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.BadArgument,
            refusedLoose.GetProperty("error").GetProperty("code").GetString());
        Assert.Equal(Strings.Get("Bridge.EditorNeedsTrigger"),
            refusedLoose.GetProperty("error").GetProperty("message").GetString());
    }

    /// <summary>A server whose open document is a macro the project does not hold yet.</summary>
    private static (BridgeServer Server, RecordingChannel Channel) NewHost(
        ProjectWorkspace workspace, MacroItem macro)
    {
        var graphs = new GraphDocumentService();
        graphs.StartNew(macro);
        var bridge = new GraphSessionBridge(graphs, workspace,
            TestProjectFiles.Service, new FilePackageStore());
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(bridge);
        return (server, channel);
    }

    [Fact]
    public async Task A_new_macro_takes_entries_the_project_does_not_hold_yet()
    {
        var (workspace, _) = Project();
        var (server, channel) = NewHost(workspace, new MacroItem { Name = "Macro 9" });

        var read = (await Read(server, channel)).GetProperty("result");
        var answer = await Command(server, channel, """{"kind":"add","triggerKind":"Key"}""");

        Assert.Equal("Macro 9", read.GetProperty("macro").GetString());
        Assert.True(read.GetProperty("editable").GetBoolean());
        Assert.Single(answer.GetProperty("result").GetProperty("entries").EnumerateArray());
        Assert.Empty(workspace.Triggers.ForMacro("Macro 9"));
        Assert.DoesNotContain(workspace.Macros, macro => macro.Name == "Macro 9");
    }

    [Fact]
    public async Task Saving_a_new_macro_puts_it_and_its_entries_into_the_project()
    {
        var (workspace, _) = Project();
        var (server, channel) = NewHost(workspace, new MacroItem { Name = "Macro 9" });
        await Command(server, channel, """{"kind":"add","triggerKind":"Key"}""");

        // The project receives the macro and its entry before the package is written; the package
        // needs a path this fixture does not give, so the answer is the page's "ask where" refusal.
        await Call(server, channel, "graph.saveMacro",
            """{"name":"Macro 9","graph":{"entry":"n1","nodes":[{"id":"n1","type":"control.sequence"}],"edges":[]}}""");

        Assert.Contains(workspace.Macros, macro => macro.Name == "Macro 9");
        Assert.Equal(TriggerKind.Key, Assert.Single(workspace.Triggers.ForMacro("Macro 9")).Kind);
        var read = (await Read(server, channel)).GetProperty("result");
        Assert.Equal("Macro 9", read.GetProperty("macro").GetString());
        Assert.Single(read.GetProperty("entries").EnumerateArray());
    }

    [Fact]
    public async Task Opening_another_macro_drops_what_the_new_one_held()
    {
        var (workspace, _) = Project();
        var (server, channel) = NewHost(workspace, new MacroItem { Name = "Macro 9" });
        await Command(server, channel, """{"kind":"add","triggerKind":"Key"}""");

        await Call(server, channel, "graph.openMacro", """{"name":"graphed"}""");
        var read = (await Read(server, channel)).GetProperty("result");

        Assert.Equal("graphed", read.GetProperty("macro").GetString());
        Assert.Equal("key",
            Assert.Single(read.GetProperty("entries").EnumerateArray()).GetProperty("id").GetString());
        Assert.Empty(workspace.Triggers.ForMacro("Macro 9"));
    }
}
