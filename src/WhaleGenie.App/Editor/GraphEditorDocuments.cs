using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Editor;

/// <summary>
/// The graph document as the rest of the application sees an editor document: which macro it
/// shows, dirty state, save, discard and close. This is the graph-side replacement for the old
/// editor document service.
/// </summary>
public sealed class GraphEditorDocuments(GraphDocumentService graph, ProjectWorkspace? workspace = null)
    : IEditorDocuments
{
    public bool HasUnsavedWork => graph.IsDirty;

    public bool HasOpenDocuments => graph.HasDocument;

    public IReadOnlyList<string> UnsavedDocuments
        => graph.IsDirty
            ? [graph.Macro?.Name is { Length: > 0 } name
                ? name
                : graph.Path is null ? "graph" : Path.GetFileName(graph.Path)]
            : [];

    public Task<EditorSaveAllResult> SaveAllAsync()
    {
        if (!graph.IsDirty)
        {
            return Task.FromResult(new EditorSaveAllResult(true, []));
        }

        if (graph.Path is null)
        {
            // A macro graph is written from the page, which knows where it goes; the exit path
            // cannot write it, so the answer is to save there first rather than to lose the work.
            return Task.FromResult(new EditorSaveAllResult(false,
                [new EditorBlockedDocument(graph.Macro?.Name ?? "graph",
                    Strings.Get("Editor.UnsavedGraphNeedsPage"))]));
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

    /// <summary>
    /// Shows one macro of the open project. A document that still holds unsaved work is left as it
    /// is: replacing it here would lose that work, and whether to save it is the page's question.
    /// Answers whether the macro was shown.
    /// </summary>
    public bool Open(string name)
    {
        var macro = workspace?.Macros.FirstOrDefault(candidate =>
            string.Equals(candidate.Name.Trim(), name.Trim(), StringComparison.OrdinalIgnoreCase));
        if (macro is null || graph.IsDirty)
        {
            return false;
        }

        graph.LoadMacro(macro, workspace!.CurrentPath);
        return true;
    }

    /// <summary>
    /// Starts a new macro under the next default name. The project does not hold it until the page
    /// saves; like opening, this leaves a document with unsaved work alone.
    /// </summary>
    public bool New()
    {
        if (workspace is null || graph.IsDirty)
        {
            return false;
        }

        graph.StartNew(new MacroItem
        {
            Name = MacroNames.NextDefault(workspace.Macros.Select(macro => macro.Name)),
        });
        return true;
    }
}
