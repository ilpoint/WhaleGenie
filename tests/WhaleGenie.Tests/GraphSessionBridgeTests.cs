using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Projects;
using WhaleGenie.Storage;

namespace WhaleGenie.Tests;

/// <summary>The graph document route: snapshot, apply and revision conflict over the real pipe.</summary>
public class GraphSessionBridgeTests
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

    [Fact]
    public async Task Snapshot_returns_the_current_graph_and_revision()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(service));

        await server.AcceptAsync("""{"id":1,"method":"graph.snapshot"}""");

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
        Assert.True(answer.GetProperty("ok").GetBoolean());
        Assert.Equal("graph", answer.GetProperty("result").GetProperty("documentId").GetString());
        Assert.Equal(1, answer.GetProperty("result").GetProperty("revision").GetInt64());
        Assert.Equal("a", answer.GetProperty("result").GetProperty("graph").GetProperty("entry").GetString());
    }

    [Fact]
    public async Task Apply_at_the_current_revision_is_applied_and_an_old_one_is_a_conflict()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(service));

        await server.AcceptAsync(
            """{"id":2,"method":"graph.apply","params":{"baseRevision":1,"graph":{"entry":"b","nodes":[],"edges":[]}}}""");
        await server.AcceptAsync(
            """{"id":3,"method":"graph.apply","params":{"baseRevision":1,"graph":{"entry":"c","nodes":[],"edges":[]}}}""");

        var applied = JsonDocument.Parse(channel.Sent[0]).RootElement;
        var conflict = JsonDocument.Parse(channel.Sent[1]).RootElement;
        Assert.Equal("applied", applied.GetProperty("result").GetProperty("status").GetString());
        Assert.Equal("conflict", conflict.GetProperty("result").GetProperty("status").GetString());
        Assert.Equal("b", service.Current.Entry);
    }

    [Fact]
    public async Task A_project_macro_graph_is_opened_and_saved_back_into_the_package()
    {
        var folder = TempFolder();
        var path = Path.Combine(folder, "project.wgmacro");
        try
        {
            var workspace = new ProjectWorkspace();
            var macro = new MacroItem { Name = "graphed" };
            macro.Graph.Entry = "a";
            macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });
            workspace.AddMacro(macro);
            Assert.True((await TestProjectFiles.Service.SaveAsync(workspace, path)).Ok);

            var graphs = new GraphDocumentService();
            var server = new BridgeServer();
            var channel = new RecordingChannel();
            server.Attach(channel);
            server.Register(new GraphSessionBridge(graphs, workspace,
                TestProjectFiles.Service, new FilePackageStore()));

            await server.AcceptAsync("""{"id":1,"method":"graph.openMacro","params":{"name":"graphed"}}""");
            await server.AcceptAsync("""
                {"id":2,"method":"graph.current","params":{"graph":
                {"entry":"c","nodes":[{"id":"c","type":"control.sequence"}],"edges":[]}}}
                """);
            Assert.True(graphs.IsDirty);
            await server.AcceptAsync("""
                {"id":3,"method":"graph.saveMacro","params":{"name":"graphed","graph":
                {"entry":"b","nodes":[{"id":"b","type":"control.sequence"}],"edges":[]}}}
                """);

            var opened = JsonDocument.Parse(channel.Sent[0]).RootElement;
            Assert.Equal("graphed", opened.GetProperty("result").GetProperty("macro").GetString());
            Assert.Equal("a", opened.GetProperty("result").GetProperty("graph")
                .GetProperty("entry").GetString());

            var read = MacroPackage.Preview(path);
            Assert.Equal("b", Assert.Single(read.Macros).Graph.Entry);
            Assert.Equal("b", macro.Graph.Entry);
            Assert.False(graphs.IsDirty);
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }

    [Fact]
    public async Task A_package_macro_can_be_opened_by_path_and_saved_without_replacing_the_project()
    {
        var folder = TempFolder();
        var path = Path.Combine(folder, "other.wgmacro");
        try
        {
            var packed = new MacroItem { Name = "外部" };
            packed.Graph.Entry = "x";
            packed.Graph.Nodes.Add(new GraphNode { Id = "x", Type = "control.sequence" });
            MacroPackage.Save(path, [packed], new ProjectTriggers(), [], "0.0.0");

            var workspace = new ProjectWorkspace();
            var graphs = new GraphDocumentService();
            var server = new BridgeServer();
            var channel = new RecordingChannel();
            server.Attach(channel);
            server.Register(new GraphSessionBridge(graphs, workspace,
                TestProjectFiles.Service, new FilePackageStore()));

            await server.AcceptAsync(JsonSerializer.Serialize(new
            {
                id = 1,
                method = "graph.openMacro",
                @params = new { path },
            }));
            await server.AcceptAsync(JsonSerializer.Serialize(new
            {
                id = 2,
                method = "graph.saveMacro",
                @params = new
                {
                    path,
                    macro = "外部",
                    graph = new
                    {
                        entry = "y",
                        nodes = new[] { new { id = "y", type = "control.sequence", x = 0, y = 0 } },
                        edges = Array.Empty<object>(),
                    },
                },
            }));

            Assert.Empty(workspace.Macros);
            var read = MacroPackage.Preview(path);
            Assert.Equal("y", Assert.Single(read.Macros).Graph.Entry);
            Assert.Equal("y", graphs.Current.Entry);
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }

    [Fact]
    public async Task A_graph_the_validator_refuses_is_not_written_to_the_package()
    {
        var folder = TempFolder();
        var path = Path.Combine(folder, "bad.wgmacro");
        try
        {
            var workspace = new ProjectWorkspace();
            var macro = new MacroItem { Name = "bad" };
            macro.Graph.Entry = "a";
            macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "does.not.exist" });
            workspace.AddMacro(macro);

            var graphs = new GraphDocumentService();
            var server = new BridgeServer();
            var channel = new RecordingChannel();
            server.Attach(channel);
            server.Register(new GraphSessionBridge(graphs, workspace,
                TestProjectFiles.Service, new FilePackageStore()));

            await server.AcceptAsync(JsonSerializer.Serialize(new
            {
                id = 1,
                method = "graph.saveMacro",
                @params = new { name = "bad", path, graph = new { entry = "a", nodes = Array.Empty<object>(), edges = Array.Empty<object>() } },
            }));

            var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
            Assert.False(answer.GetProperty("ok").GetBoolean());
            Assert.Contains(GraphProblemCode.EntryNotInGraph,
                answer.GetProperty("error").GetProperty("message").GetString(),
                StringComparison.Ordinal);
            Assert.False(File.Exists(path));
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }

    [Fact]
    public async Task Saving_a_project_macro_before_the_project_has_a_path_says_where_to_write()
    {
        // The workbench starts from "new macro": the workspace holds the macro but has never been
        // filed anywhere, so saving the macro has nowhere to go — and the refusal has to say that
        // rather than a generic "saving failed".
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "unfiled" };
        macro.Graph.Entry = "a";
        macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });
        workspace.AddMacro(macro);

        var graphs = new GraphDocumentService();
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, workspace,
            TestProjectFiles.Service, new FilePackageStore()));

        await server.AcceptAsync("""{"id":1,"method":"graph.openMacro","params":{"name":"unfiled"}}""");
        await server.AcceptAsync("""
            {"id":2,"method":"graph.saveMacro","params":{"name":"unfiled","graph":
            {"entry":"b","nodes":[{"id":"b","type":"control.sequence"}],"edges":[]}}}
            """);

        var answer = JsonDocument.Parse(channel.Sent[1]).RootElement;
        Assert.False(answer.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.NeedsPath, answer.GetProperty("error").GetProperty("code").GetString());
        Assert.Equal(Strings.Get("Bridge.SaveMacroNeedsPath"),
            answer.GetProperty("error").GetProperty("message").GetString());
    }

    [Fact]
    public async Task A_new_macro_refuses_a_package_path_that_already_exists()
    {
        // A new macro is written as a package of its own; a path that is taken would lose every
        // macro in it, so the save says no and leaves the file exactly as it was.
        var folder = TempFolder();
        var path = Path.Combine(folder, "taken.wgmacro");
        try
        {
            await File.WriteAllTextAsync(path, "not a package");
            var server = new BridgeServer();
            var channel = new RecordingChannel();
            server.Attach(channel);
            server.Register(new GraphSessionBridge(new GraphDocumentService(), null, null,
                new FilePackageStore()));

            var json = "{\"id\":1,\"method\":\"graph.saveMacro\",\"params\":{\"path\":"
                + JsonSerializer.Serialize(path)
                + ",\"name\":\"fresh\",\"graph\":{\"entry\":\"b\",\"nodes\":[{\"id\":\"b\","
                + "\"type\":\"control.sequence\"}],\"edges\":[]}}}";
            await server.AcceptAsync(json);

            var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
            Assert.False(answer.GetProperty("ok").GetBoolean());
            Assert.Equal(Strings.Format("Bridge.NewMacroPackageExists", "taken.wgmacro"),
                answer.GetProperty("error").GetProperty("message").GetString());
            Assert.Equal("not a package", await File.ReadAllTextAsync(path));
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }

    [Fact]
    public async Task Opening_a_macro_that_still_holds_a_step_tree_turns_it_into_a_graph()
    {
        // A recorded or imported macro still has a step tree and no graph. The page would show an
        // empty canvas, and the first save would drop the steps, so the open itself says no.
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "recorded" };
        macro.Steps.Add(new MacroStep { Type = "control.delay", Id = "s1" });
        workspace.AddMacro(macro);

        var graphs = new GraphDocumentService();
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, workspace,
            TestProjectFiles.Service, new FilePackageStore()));

        await server.AcceptAsync("""{"id":1,"method":"graph.openMacro","params":{"name":"recorded"}}""");

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
        // A recording or an import is edited as a graph like anything else: the tree becomes its
        // graph the first time the page opens it.
        Assert.True(answer.GetProperty("ok").GetBoolean());
        Assert.True(graphs.HasDocument);
        Assert.True(macro.HasGraph);
    }

    [Fact]
    public async Task Saving_a_graph_over_a_macro_that_still_holds_a_step_tree_writes_the_graph()
    {
        // The document can be pointed at such a macro by something other than this bridge; the save
        // is the last place the steps could still be lost, so it refuses too.
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "recorded" };
        var recorded = new MacroStep { Type = "control.delay", Id = "s1" };
        recorded.Parameters.Add(new StepParameter
        {
            Name = "ms",
            Kind = ActionParameterKind.Number,
            Written = Formula.Number(1),
        });
        macro.Steps.Add(recorded);
        workspace.AddMacro(macro);
        var path = Path.Combine(TempFolder(), "project.wgmacro");
        Assert.True((await TestProjectFiles.Service.SaveAsync(workspace, path)).Ok);

        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, workspace,
            TestProjectFiles.Service, new FilePackageStore()));

        await server.AcceptAsync("""
            {"id":1,"method":"graph.saveMacro","params":{"name":"recorded","graph":
            {"entry":"b","nodes":[{"id":"b","type":"control.delay","params":{"ms":1}}],"edges":[]}}}
            """);

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
        Assert.True(answer.GetProperty("ok").GetBoolean());
        Assert.Single(macro.Steps);
        Assert.True(macro.HasGraph);
    }

    [Fact]
    public async Task The_action_catalogue_names_every_action_a_new_macro_may_use()
    {
        // The palette shows names, not keys, and it must not offer what a new macro may not use.
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(new GraphDocumentService()));

        await server.AcceptAsync("""{"id":1,"method":"graph.actions"}""");

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
        Assert.True(answer.GetProperty("ok").GetBoolean());
        var actions = answer.GetProperty("result").GetProperty("actions");
        Assert.True(actions.GetArrayLength() > 100);
        var delay = actions.EnumerateArray()
            .First(entry => entry.GetProperty("key").GetString() == "control.delay");
        Assert.False(string.IsNullOrWhiteSpace(delay.GetProperty("name").GetString()));
        Assert.DoesNotContain(actions.EnumerateArray(),
            entry => entry.GetProperty("key").GetString() == "control.sequence");

        // The library draws a flow dock and a basic dock, each with its own sections.
        Assert.Equal("Control", delay.GetProperty("category").GetString());
        Assert.Equal("Waiting", delay.GetProperty("group").GetString());
        Assert.False(string.IsNullOrWhiteSpace(delay.GetProperty("groupLabel").GetString()));
        Assert.Equal(2, delay.GetProperty("groupRank").GetInt32());

        var path = actions.EnumerateArray()
            .First(entry => entry.GetProperty("key").GetString() == "file.path");
        Assert.Equal("File", path.GetProperty("category").GetString());
        Assert.Equal("Paths", path.GetProperty("group").GetString());
        Assert.False(string.IsNullOrWhiteSpace(path.GetProperty("categoryLabel").GetString()));
        Assert.Equal(7, path.GetProperty("categoryRank").GetInt32());
    }

    [Fact]
    public async Task Telling_the_host_what_the_page_shows_marks_the_document_unsaved()
    {
        // The page owns the edits; until it says what it is showing, the host has nothing to protect.
        var graphs = new GraphDocumentService();
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs));

        await server.AcceptAsync("""
            {"id":1,"method":"graph.current","params":{"graph":
            {"entry":"b","nodes":[{"id":"b","type":"control.sequence"}],"edges":[]}}}
            """);

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
        Assert.True(answer.GetProperty("ok").GetBoolean());
        Assert.True(graphs.IsDirty);
        Assert.Equal("b", graphs.Current.Entry);
    }

    [Fact]
    public async Task The_value_window_builds_a_number_and_hands_it_back_as_the_file_writes_it()
    {
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs));
        var label = ActionCatalog.Find("control.delay")!.Parameters.Single().Label;
        var shown = string.IsNullOrWhiteSpace(label) ? "ms" : label;

        await server.AcceptAsync("""
            {"id":1,"method":"graph.value","params":{"kind":"open","type":"control.delay","parameter":"ms","value":null}}
            """);
        await server.AcceptAsync("""
            {"id":2,"method":"graph.value","params":{"kind":"command","action":"typingText","text":"2500"}}
            """);
        await server.AcceptAsync("""
            {"id":3,"method":"graph.value","params":{"kind":"command","action":"insertTyped"}}
            """);
        await server.AcceptAsync("""{"id":4,"method":"graph.value","params":{"kind":"confirm"}}""");

        var opened = JsonDocument.Parse(channel.Sent[0]).RootElement.GetProperty("result");
        var typed = JsonDocument.Parse(channel.Sent[1]).RootElement.GetProperty("result");
        var built = JsonDocument.Parse(channel.Sent[2]).RootElement.GetProperty("result");
        var confirmed = JsonDocument.Parse(channel.Sent[3]).RootElement.GetProperty("result");
        Assert.Contains(shown, opened.GetProperty("targetLine").GetString());
        Assert.Equal("2500", typed.GetProperty("typingText").GetString());
        Assert.True(built.GetProperty("canConfirm").GetBoolean());
        Assert.True(confirmed.GetProperty("closed").GetBoolean());
        Assert.True(confirmed.GetProperty("applied").GetBoolean());
        Assert.Equal(2500, confirmed.GetProperty("value").GetInt32());
    }

    [Fact]
    public async Task Leaving_the_value_window_keeps_the_parameter_as_it_was()
    {
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs));

        await server.AcceptAsync("""
            {"id":1,"method":"graph.value","params":{"kind":"open","type":"control.delay","parameter":"ms","value":1000}}
            """);
        await server.AcceptAsync("""{"id":2,"method":"graph.value","params":{"kind":"cancel"}}""");

        var cancelled = JsonDocument.Parse(channel.Sent[1]).RootElement.GetProperty("result");
        Assert.True(cancelled.GetProperty("closed").GetBoolean());
        Assert.False(cancelled.GetProperty("applied").GetBoolean());
        Assert.Equal(JsonValueKind.Null, cancelled.GetProperty("value").ValueKind);
    }

    [Fact]
    public async Task A_field_that_is_not_one_whole_value_is_refused_by_the_value_window()
    {
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs));

        await server.AcceptAsync("""
            {"id":1,"method":"graph.value","params":{"kind":"open","type":"control.repeat","parameter":"returns","value":[]}}
            """);
        await server.AcceptAsync("""
            {"id":2,"method":"graph.value","params":{"kind":"open","type":"missing.action","parameter":"x"}}
            """);
        await server.AcceptAsync("""
            {"id":3,"method":"graph.value","params":{"kind":"command","action":"undo"}}
            """);

        var rows = JsonDocument.Parse(channel.Sent[0]).RootElement;
        var unknown = JsonDocument.Parse(channel.Sent[1]).RootElement;
        var closed = JsonDocument.Parse(channel.Sent[2]).RootElement;
        Assert.False(rows.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.BadArgument, rows.GetProperty("error").GetProperty("code").GetString());
        Assert.Equal(Strings.Get("Graph.ValueNotEditable"),
            rows.GetProperty("error").GetProperty("message").GetString());
        Assert.False(unknown.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.BadArgument, unknown.GetProperty("error").GetProperty("code").GetString());
        Assert.False(closed.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.BadArgument, closed.GetProperty("error").GetProperty("code").GetString());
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

    [Fact]
    public async Task A_pick_hands_the_picker_answer_back_as_the_value_the_file_keeps()
    {
        var pickers = new FakePickers(new GraphPickResult(true, string.Empty, "#btn", "记事本", string.Empty));
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, pickers: pickers));

        await server.AcceptAsync("""
            {"id":1,"method":"graph.pick","params":{"type":"uia.click","parameter":"uiSelector",
            "value":null,"params":{"anchorElement":"#old"}}}
            """);

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement.GetProperty("result");
        Assert.True(answer.GetProperty("chosen").GetBoolean());
        Assert.Equal("#btn", answer.GetProperty("value").GetString());
        Assert.Equal(GraphPickKind.Element, Assert.Single(pickers.Asked).Kind);
    }

    [Fact]
    public async Task A_pick_is_refused_for_a_field_without_one_and_without_a_host()
    {
        var graphs = new GraphDocumentService();
        graphs.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs,
            pickers: new FakePickers(GraphPickResult.Cancelled)));

        await server.AcceptAsync("""
            {"id":1,"method":"graph.pick","params":{"type":"control.delay","parameter":"ms","value":1}}
            """);
        await server.AcceptAsync("""
            {"id":2,"method":"graph.pick","params":{"type":"vision.findImage","parameter":"region","value":[]}}
            """);
        await server.AcceptAsync("""
            {"id":3,"method":"graph.pick","params":{"type":"missing.action","parameter":"x"}}
            """);

        foreach (var sent in channel.Sent)
        {
            var answer = JsonDocument.Parse(sent).RootElement;
            Assert.False(answer.GetProperty("ok").GetBoolean());
            Assert.Equal(BridgeErrors.BadArgument, answer.GetProperty("error").GetProperty("code").GetString());
            Assert.Equal(Strings.Get("Graph.PickUnavailable"),
                answer.GetProperty("error").GetProperty("message").GetString());
        }
    }

    private static string TempFolder()
    {
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-tests",
            Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        return folder;
    }
}
