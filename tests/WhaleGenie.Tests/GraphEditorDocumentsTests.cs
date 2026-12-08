using System.IO;
using System.Linq;
using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

public class GraphEditorDocumentsTests
{
    [Fact]
    public async Task A_dirty_graph_without_a_path_blocks_save_all()
    {
        var graph = new GraphDocumentService();
        graph.Load(new MacroGraph { Entry = "a" });
        var documents = new GraphEditorDocuments(graph);

        var result = await documents.SaveAllAsync();

        Assert.True(documents.HasUnsavedWork);
        Assert.True(documents.HasOpenDocuments);
        Assert.False(result.Saved);
        Assert.Single(result.Blocked);
    }

    [Fact]
    public async Task Saving_to_a_path_clears_the_dirty_flag_and_discard_reloads()
    {
        var path = Path.GetTempFileName();
        try
        {
            var graph = new GraphDocumentService();
            graph.Load(new MacroGraph { Entry = "b" });
            var documents = new GraphEditorDocuments(graph);
            graph.SaveToFile(path);

            Assert.False(documents.HasUnsavedWork);
            Assert.Empty(documents.UnsavedDocuments);

            graph.Load(new MacroGraph { Entry = "changed" });
            Assert.True(documents.HasUnsavedWork);
            await documents.DiscardAllAsync();
            Assert.Equal("b", graph.Current.Entry);
            Assert.False(documents.HasUnsavedWork);
        }
        finally
        {
            File.Delete(path);
        }
    }

    [Fact]
    public async Task Closing_removes_the_open_document()
    {
        var graph = new GraphDocumentService();
        graph.Load(new MacroGraph { Entry = "a" });
        var documents = new GraphEditorDocuments(graph);

        await documents.CloseAllAsync();

        Assert.False(documents.HasOpenDocuments);
        Assert.False(documents.HasUnsavedWork);
        Assert.Empty(documents.UnsavedDocuments.ToArray());
    }
}
