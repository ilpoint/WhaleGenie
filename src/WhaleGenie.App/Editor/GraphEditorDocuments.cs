using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;

namespace WhaleGenie.Editor;

/// <summary>
/// The graph document as the rest of the application sees an editor document: dirty state, save,
/// discard and close. This is the graph-side replacement for the old editor document service.
/// </summary>
public sealed class GraphEditorDocuments(GraphDocumentService graph) : IEditorDocuments
{
    public bool HasUnsavedWork => graph.IsDirty;

    public bool HasOpenDocuments => graph.HasDocument;

    public IReadOnlyList<string> UnsavedDocuments
        => graph.IsDirty
            ? [graph.Path is null ? "graph" : Path.GetFileName(graph.Path)]
            : [];

    public Task<EditorSaveAllResult> SaveAllAsync()
    {
        if (!graph.IsDirty)
        {
            return Task.FromResult(new EditorSaveAllResult(true, []));
        }

        if (graph.Path is null)
        {
            return Task.FromResult(new EditorSaveAllResult(false,
                [new EditorBlockedDocument("graph", "The graph has not been given a file path.")]));
        }

        graph.Save();
        return Task.FromResult(new EditorSaveAllResult(true, []));
    }

    public Task DiscardAllAsync()
    {
        graph.Discard();
        return Task.CompletedTask;
    }

    public Task CloseAllAsync()
    {
        graph.Clear();
        return Task.CompletedTask;
    }
}
