using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

public class GraphDocumentServiceTests
{
    [Fact]
    public void Loading_bumps_the_revision_and_raises_changed()
    {
        var service = new GraphDocumentService();
        var changed = 0;
        service.Changed += () => changed++;

        service.Load(new MacroGraph { Entry = "a" });

        Assert.Equal("a", service.Current.Entry);
        Assert.Equal(1, service.Revision);
        Assert.Equal(1, changed);
    }

    [Fact]
    public void Applying_a_draft_at_the_current_revision_replaces_the_graph()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });

        var result = service.Apply(new MacroGraph { Entry = "b" }, service.Revision);

        Assert.Equal(GraphApplyResult.Applied, result);
        Assert.Equal("b", service.Current.Entry);
        Assert.Equal(2, service.Revision);
    }

    [Fact]
    public void Applying_a_draft_at_an_old_revision_conflicts_and_keeps_the_graph()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });

        var result = service.Apply(new MacroGraph { Entry = "b" }, 0);

        Assert.Equal(GraphApplyResult.Conflict, result);
        Assert.Equal("a", service.Current.Entry);
        Assert.Equal(1, service.Revision);
    }

    [Fact]
    public async Task A_dirty_macro_graph_is_named_by_its_macro_and_cannot_be_saved_from_the_exit_path()
    {
        // The exit path cannot write a macro graph: the page knows where it goes, so the honest
        // answer is to save there first rather than to lose the work.
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(new MacroItem { Name = "演示" }, null);
        graphs.MarkDirty();
        var documents = new GraphEditorDocuments(graphs);

        Assert.True(documents.HasUnsavedWork);
        Assert.Equal(["演示"], documents.UnsavedDocuments);

        var result = await documents.SaveAllAsync();

        Assert.False(result.Saved);
        Assert.Equal(Strings.Get("Editor.UnsavedGraphNeedsPage"), Assert.Single(result.Blocked).Problem);
    }

    [Fact]
    public async Task A_document_nobody_changed_has_nothing_to_save()
    {
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(new MacroItem { Name = "演示" }, null);
        var documents = new GraphEditorDocuments(graphs);

        Assert.False(documents.HasUnsavedWork);
        Assert.Empty(documents.UnsavedDocuments);
        Assert.True((await documents.SaveAllAsync()).Saved);
    }
}
