using System;
using WhaleGenie.Models;

namespace WhaleGenie.Editor;

/// <summary>Outcome of applying a graph draft against the revision it was based on.</summary>
public enum GraphApplyResult
{
    Applied,
    Conflict,
}

/// <summary>
/// The graph document the thin bridge will serve: one current graph and the revision a draft was
/// based on. This is intentionally small; file I/O and validation stay with GraphFile/GraphValidator.
/// </summary>
public sealed class GraphDocumentService
{
    private MacroGraph _current = new();
    private long _revision;

    public event Action? Changed;

    public MacroGraph Current => _current;

    public long Revision => _revision;

    public void Load(MacroGraph graph)
    {
        ArgumentNullException.ThrowIfNull(graph);
        _current = graph;
        _revision++;
        Changed?.Invoke();
    }

    public GraphApplyResult Apply(MacroGraph graph, long baseRevision)
    {
        ArgumentNullException.ThrowIfNull(graph);
        if (baseRevision != _revision)
        {
            return GraphApplyResult.Conflict;
        }

        _current = graph;
        _revision++;
        Changed?.Invoke();
        return GraphApplyResult.Applied;
    }
}
