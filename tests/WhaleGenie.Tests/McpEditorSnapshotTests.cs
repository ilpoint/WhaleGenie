using System;
using System.Linq;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Editor;
using WhaleGenie.Mcp;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Projects;
using WhaleGenie.ViewModels;
using Xunit;

namespace WhaleGenie.Tests;

/// <summary>
/// The graph page's unsaved work and the MCP draft: the draft reads what the page holds, and a
/// draft that would put a different body into the macro the page has open is not written.
/// </summary>
public class McpEditorSnapshotTests
{
    [Fact]
    public void A_draft_reads_the_graph_the_page_has_not_saved()
    {
        Ui.RunAsync(async () =>
        {
            var (project, live, _) = Opened();

            var basis = await live.SnapshotAsync();

            var macro = Assert.Single(basis.Macros);
            Assert.Equal("2500", macro.Graph.Nodes[0].Parameters["ms"]!.ToJsonString());
            Assert.Equal("1", project.Macros[0].Graph.Nodes[0].Parameters["ms"]!.ToJsonString());
            return true;
        });
    }

    [Fact]
    public void A_draft_that_changes_the_macro_the_page_has_open_is_not_applied()
    {
        Ui.RunAsync(async () =>
        {
            var (project, live, _) = Opened();
            var draft = new McpDraftStore().Create(await live.SnapshotAsync()).Draft;
            draft.Put(new JsonObject
            {
                ["name"] = "原宏",
                ["graph"] = JsonNode.Parse(Different),
            });

            var refusal = await Assert.ThrowsAsync<McpFailure>(
                () => live.ApplyAsync(draft.Basis, draft.MacroSnapshot(), draft.Globals));

            Assert.Equal(McpErrors.OpenInEditor, refusal.Code);
            Assert.Equal("1", project.Macros[0].Graph.Nodes[0].Parameters["ms"]!.ToJsonString());
            return true;
        });
    }

    [Fact]
    public void A_draft_is_not_applied_while_the_page_holds_unsaved_changes()
    {
        Ui.RunAsync(async () =>
        {
            var (project, live, _) = Opened();
            var draft = new McpDraftStore().Create(await live.SnapshotAsync()).Draft;
            draft.Put(new JsonObject
            {
                ["name"] = "另一个",
                ["graph"] = JsonNode.Parse(Saved),
            });

            // The draft leaves the open macro as the page holds it, and is still refused: applying
            // it would write the person's unsaved work into the project for them.
            var refusal = await Assert.ThrowsAsync<McpFailure>(
                () => live.ApplyAsync(draft.Basis, draft.MacroSnapshot(), draft.Globals));

            Assert.Equal(McpErrors.OpenInEditor, refusal.Code);
            Assert.Single(project.Macros);
            return true;
        });
    }

    [Fact]
    public void A_draft_that_leaves_an_open_macro_without_unsaved_changes_alone_is_applied()
    {
        Ui.RunAsync(async () =>
        {
            var (project, live, _) = Opened(unsaved: false);
            var draft = new McpDraftStore().Create(await live.SnapshotAsync()).Draft;
            draft.Put(new JsonObject
            {
                ["name"] = "另一个",
                ["graph"] = JsonNode.Parse(Saved),
            });

            var revision = await live.ApplyAsync(draft.Basis, draft.MacroSnapshot(), draft.Globals);

            Assert.True(revision > 0);
            Assert.Contains(project.Macros, macro => macro.Name == "另一个");
            return true;
        });
    }

    private const string Saved =
        """{"entry":"d1","nodes":[{"id":"d1","type":"control.delay","params":{"ms":1}}],"edges":[]}""";

    private const string Unsaved =
        """{"entry":"d1","nodes":[{"id":"d1","type":"control.delay","params":{"ms":2500}}],"edges":[]}""";

    private const string Different =
        """{"entry":"d1","nodes":[{"id":"d1","type":"control.delay","params":{"ms":9999}}],"edges":[]}""";

    /// <summary>A project whose one macro is open in the graph page, by default with an unsaved edit.</summary>
    private static (MainViewModel Project, McpLiveProject Live, GraphDocumentService Documents) Opened(
        bool unsaved = true)
    {
        var project = new MainViewModel();
        var macro = new MacroItem { Name = "原宏" };
        macro.Graph = GraphFile.Read(JsonNode.Parse(Saved)!.AsObject());
        project.AddMacro(macro);

        var documents = new GraphDocumentService();
        documents.LoadMacro(project.Macros[0], null);
        if (unsaved)
        {
            documents.Adopt(GraphFile.Read(JsonNode.Parse(Unsaved)!.AsObject()));
            documents.MarkDirty();
        }

        var live = new McpLiveProject(project.Workspace, DirectUiDispatcher.Instance,
            new FilePackageStore(), documents: documents);
        return (project, live, documents);
    }
}
