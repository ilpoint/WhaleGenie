using System.Linq;
using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

/// <summary>
/// Which macro the graph page shows: the named one of the project, or a new one that is not in the
/// project until the page saves it. A document with unsaved work is never replaced from here.
/// </summary>
public class GraphEditorDocumentsTests
{
    [Fact]
    public void Opening_shows_the_named_macro_and_starting_a_new_one_keeps_it_out_of_the_project()
    {
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem { Name = "graphed" };
        workspace.AddMacro(macro);
        var graph = new GraphDocumentService();
        var documents = new GraphEditorDocuments(graph, workspace);

        Assert.True(documents.Open(" Graphed "));
        Assert.Same(macro, graph.Macro);
        Assert.False(graph.IsNew);

        Assert.True(documents.New());
        Assert.True(graph.IsNew);
        Assert.Equal(MacroNames.NextDefault(workspace.Macros.Select(item => item.Name)), graph.Macro?.Name);
        Assert.DoesNotContain(workspace.Macros, item => ReferenceEquals(item, graph.Macro));
    }

    [Fact]
    public void A_document_with_unsaved_work_is_left_alone_and_an_unknown_macro_is_not_shown()
    {
        var workspace = new ProjectWorkspace();
        var first = new MacroItem { Name = "first" };
        var second = new MacroItem { Name = "second" };
        workspace.AddMacro(first);
        workspace.AddMacro(second);
        var graph = new GraphDocumentService();
        var documents = new GraphEditorDocuments(graph, workspace);
        Assert.True(documents.Open("first"));

        graph.MarkDirty();

        Assert.False(documents.Open("second"));
        Assert.False(documents.New());
        Assert.Same(first, graph.Macro);

        graph.MarkSaved();
        Assert.False(documents.Open("missing"));
        Assert.Same(first, graph.Macro);
    }
}
