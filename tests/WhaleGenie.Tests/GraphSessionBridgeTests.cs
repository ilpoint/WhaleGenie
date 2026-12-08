using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Editor;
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
                {"id":2,"method":"graph.saveMacro","params":{"name":"graphed","graph":
                {"entry":"b","nodes":[{"id":"b","type":"control.sequence"}],"edges":[]}}}
                """);

            var opened = JsonDocument.Parse(channel.Sent[0]).RootElement;
            Assert.Equal("graphed", opened.GetProperty("result").GetProperty("macro").GetString());
            Assert.Equal("a", opened.GetProperty("result").GetProperty("graph")
                .GetProperty("entry").GetString());

            var read = MacroPackage.Preview(path);
            Assert.Equal("b", Assert.Single(read.Macros).Graph.Entry);
            Assert.Equal("b", macro.Graph.Entry);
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

    private static string TempFolder()
    {
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-tests",
            Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        return folder;
    }
}
