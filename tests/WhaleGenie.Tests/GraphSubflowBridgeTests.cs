using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Projects;
using WhaleGenie.Storage;

namespace WhaleGenie.Tests;

/// <summary>
/// What a call node may name, over the real pipe: the open project's other workflows, the public
/// Subflows of the shelf and of the machine library, and the import that copies one of them in.
/// The project's file is never written here; the program's own save does that.
/// </summary>
public class GraphSubflowBridgeTests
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

    /// <summary>A machine library that cannot be read, which must not hide the project's own shelf.</summary>
    private sealed class BrokenLibrary : IPublicLibraryStore
    {
        public string Path => string.Empty;

        public IReadOnlyList<PublicMacroEntry> Load(string? path = null)
            => throw new InvalidDataException("broken");

        public void Save(IReadOnlyList<PublicMacroEntry> entries, string appVersion,
            string? path = null)
        {
        }

        public MacroItem CopyToProject(PublicMacroEntry entry, string assetFolder,
            string? sourceAssetFolder = null)
            => throw new InvalidDataException("broken");
    }

    private static (BridgeServer Server, RecordingChannel Channel) Host(ProjectWorkspace? workspace,
        GraphDocumentService graphs, IPublicLibraryStore? library = null)
    {
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, workspace, publicLibrary: library));
        return (server, channel);
    }

    private static async Task<JsonElement> Call(BridgeServer server, RecordingChannel channel,
        string method, string parameters = "{}")
    {
        var index = channel.Sent.Count;
        await server.AcceptAsync("{\"id\":" + (index + 1) + ",\"method\":\"" + method
            + "\",\"params\":" + parameters + "}");
        return JsonDocument.Parse(channel.Sent[index]).RootElement;
    }

    private static (ProjectWorkspace Workspace, MacroItem Macro) Project()
    {
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "graphed", Description = "counts", Group = "work" };
        macro.Parameters.Add(new MacroParameter { Name = "total" });
        macro.Parameters.Add(new MacroParameter { Name = "alpha" });
        macro.Results.Add(new MacroResult { Name = "rows" });
        macro.Graph.Entry = "a";
        macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });
        workspace.AddMacro(macro);

        var other = new MacroItem { Name = "other", Description = "does the rest", Group = "play" };
        other.Parameters.Add(new MacroParameter { Name = "one" });
        workspace.AddMacro(other);

        var third = new MacroItem { Name = "third" };
        third.Results.Add(new MacroResult { Name = "a" });
        third.Results.Add(new MacroResult { Name = "b" });
        workspace.AddMacro(third);
        return (workspace, macro);
    }

    private static MacroItem LibraryMacro()
    {
        var macro = new MacroItem { Name = "shared", Description = "from the machine" };
        macro.Steps.Add(new MacroStep { Type = "control.delay", Id = "s1" });
        return macro;
    }

    private static List<string?> Names(JsonElement rows)
        => [.. rows.EnumerateArray().Select(row => row.GetProperty("name").GetString())];

    private static string TempFolder()
    {
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-tests",
            Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        return folder;
    }

    [Fact]
    public async Task The_list_leaves_the_open_workflow_out_and_counts_what_the_others_declare()
    {
        var (workspace, macro) = Project();
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var (server, channel) = Host(workspace, graphs);

        var result = (await Call(server, channel, "graph.subflows")).GetProperty("result");

        Assert.Equal("graphed", result.GetProperty("macro").GetString());
        var workflows = result.GetProperty("workflows");
        Assert.Equal(new[] { "other", "third" }, Names(workflows));
        var other = workflows.EnumerateArray().First();
        Assert.Equal("does the rest", other.GetProperty("description").GetString());
        Assert.Equal("play", other.GetProperty("group").GetString());
        Assert.Equal(1, other.GetProperty("parameters").GetInt32());
        Assert.Equal(0, other.GetProperty("results").GetInt32());
        Assert.Equal(2, workflows.EnumerateArray().Last().GetProperty("results").GetInt32());
        Assert.Empty(result.GetProperty("public").EnumerateArray());

        // A loose graph file has no workflow, and a session with no project has nothing to list.
        var loose = new GraphDocumentService();
        loose.Load(new MacroGraph { Entry = "a" });
        var (looseServer, looseChannel) = Host(workspace, loose);
        var (noProjectServer, noProjectChannel) = Host(null, graphs);
        var looseResult = (await Call(looseServer, looseChannel, "graph.subflows")).GetProperty("result");
        var noProject = (await Call(noProjectServer, noProjectChannel, "graph.subflows")).GetProperty("result");

        Assert.Equal(string.Empty, looseResult.GetProperty("macro").GetString());
        Assert.Equal(new[] { "graphed", "other", "third" }, Names(looseResult.GetProperty("workflows")));
        Assert.Empty(noProject.GetProperty("workflows").EnumerateArray());
        Assert.Empty(noProject.GetProperty("public").EnumerateArray());
    }

    [Fact]
    public async Task Public_entries_come_from_the_project_shelf_and_the_machine_library()
    {
        var folder = TempFolder();
        try
        {
            var (workspace, macro) = Project();
            workspace.MergeLibrary([
                new PublicMacroEntry("shelf-id", 2,
                    new MacroItem { Name = "shelf", Description = "from the shelf" }),
            ]);
            var libraryPath = Path.Combine(folder, "library.wgmacro");
            PublicMacroLibrary.Save(libraryPath, [new PublicMacroEntry("local-id", 3, LibraryMacro())],
                "test");
            var graphs = new GraphDocumentService();
            graphs.LoadMacro(macro, null);
            var (server, channel) = Host(workspace, graphs, new FilePublicLibraryStore(libraryPath));
            var (brokenServer, brokenChannel) = Host(workspace, graphs, new BrokenLibrary());

            var listed = (await Call(server, channel, "graph.subflows")).GetProperty("result");
            var broken = (await Call(brokenServer, brokenChannel, "graph.subflows")).GetProperty("result");

            var rows = listed.GetProperty("public").EnumerateArray().ToList();
            Assert.Equal(new[] { "shelf-id", "local-id" }, rows.Select(row => row.GetProperty("id").GetString()));
            Assert.Equal(new[] { 2, 3 }, rows.Select(row => row.GetProperty("version").GetInt32()));
            Assert.Equal(new[] { "shelf", "shared" }, rows.Select(row => row.GetProperty("name").GetString()));
            Assert.Equal(new[] { "from the shelf", "from the machine" },
                rows.Select(row => row.GetProperty("description").GetString()));
            Assert.Equal(new[] { "project", "local" }, rows.Select(row => row.GetProperty("source").GetString()));

            // A machine library that cannot be read must not hide the project's own shelf.
            Assert.Equal(new[] { "shelf-id" },
                broken.GetProperty("public").EnumerateArray().Select(row => row.GetProperty("id").GetString()));
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }

    [Fact]
    public async Task Import_copies_the_entry_into_the_project_lists_it_and_writes_no_file()
    {
        var folder = TempFolder();
        var libraryFolder = TempFolder();
        try
        {
            var (workspace, macro) = Project();
            workspace.CurrentPath = Path.Combine(folder, "project.wgmacro");
            workspace.MergeLibrary([
                new PublicMacroEntry("shelf-id", 2, new MacroItem { Name = "shelf" }),
            ]);
            var libraryPath = Path.Combine(libraryFolder, "library.wgmacro");
            PublicMacroLibrary.Save(libraryPath, [new PublicMacroEntry("local-id", 3, LibraryMacro())],
                "test");
            var graphs = new GraphDocumentService();
            graphs.LoadMacro(macro, null);
            var (server, channel) = Host(workspace, graphs, new FilePublicLibraryStore(libraryPath));

            var imported = (await Call(server, channel, "graph.subflow",
                """{"kind":"import","id":"local-id","version":3,"source":"local"}""")).GetProperty("result");
            var shelf = (await Call(server, channel, "graph.subflow",
                """{"kind":"import","id":"shelf-id","version":2,"source":"project"}""")).GetProperty("result");

            Assert.Equal("shared", imported.GetProperty("name").GetString());
            Assert.Equal(new[] { "other", "third", "shared" },
                Names(imported.GetProperty("subflows").GetProperty("workflows")));
            Assert.Equal("shelf", shelf.GetProperty("name").GetString());
            Assert.Equal(new[] { "other", "third", "shared", "shelf" },
                Names(shelf.GetProperty("subflows").GetProperty("workflows")));

            var copy = workspace.Macros.Single(candidate => candidate.Name == "shared");
            Assert.Equal("local-id", copy.Origin?.Id);
            Assert.Equal("from the machine", copy.Description);
            Assert.Single(copy.Steps);
            Assert.True(workspace.IsDirty);
            Assert.False(File.Exists(workspace.CurrentPath));
            Assert.Empty(Directory.GetFiles(folder));
            Assert.Empty(Directory.GetDirectories(folder));
        }
        finally
        {
            Directory.Delete(folder, true);
            Directory.Delete(libraryFolder, true);
        }
    }

    [Fact]
    public async Task An_unknown_entry_or_another_kind_is_refused_and_a_taken_name_gets_one_of_its_own()
    {
        var (workspace, macro) = Project();
        workspace.IsDirty = false;
        workspace.MergeLibrary([new PublicMacroEntry("shelf-id", 2, new MacroItem { Name = "other" })]);
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(macro, null);
        var missing = Path.Combine(Path.GetTempPath(), "whalegenie-tests",
            "missing-" + Guid.NewGuid().ToString("N") + MacroPackage.Extension);
        var (server, channel) = Host(workspace, graphs, new FilePublicLibraryStore(missing));
        var (noProjectServer, noProjectChannel) = Host(null, graphs, new FilePublicLibraryStore(missing));

        var unknown = await Call(server, channel, "graph.subflow",
            """{"kind":"import","id":"nope","version":1,"source":"local"}""");
        var version = await Call(server, channel, "graph.subflow",
            """{"kind":"import","id":"shelf-id","version":7,"source":"project"}""");
        var noProject = await Call(noProjectServer, noProjectChannel, "graph.subflow",
            """{"kind":"import","id":"shelf-id","version":2,"source":"project"}""");
        var kind = await Call(server, channel, "graph.subflow", """{"kind":"export","id":"shelf-id"}""");
        var shape = await Call(server, channel, "graph.subflow", "\"not an object\"");
        // The refused calls added nothing to the project.
        Assert.Equal(3, workspace.Macros.Count);
        var clash = (await Call(server, channel, "graph.subflow",
            """{"kind":"import","id":"shelf-id","version":2,"source":"project"}""")).GetProperty("result");

        foreach (var answer in new[] { unknown, version, noProject })
        {
            Assert.False(answer.GetProperty("ok").GetBoolean());
            Assert.Equal(Strings.Get("Library.UseFailed"),
                answer.GetProperty("error").GetProperty("message").GetString());
        }

        foreach (var answer in new[] { kind, shape })
        {
            Assert.False(answer.GetProperty("ok").GetBoolean());
            Assert.Equal(BridgeErrors.BadArgument,
                answer.GetProperty("error").GetProperty("code").GetString());
        }

        // A workflow the project already has keeps its name; the copy is reachable by one of its own.
        var name = clash.GetProperty("name").GetString();
        Assert.NotEqual("other", name);
        Assert.StartsWith("other (", name);
        Assert.Equal(new[] { "other", "third", name },
            Names(clash.GetProperty("subflows").GetProperty("workflows")));
        Assert.Equal("other", workspace.Macros[1].Name);
        Assert.Equal(4, workspace.Macros.Count);
        Assert.True(workspace.IsDirty);
    }
}
