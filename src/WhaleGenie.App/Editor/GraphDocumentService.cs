using System;
using System.IO;
using System.Text.Json.Nodes;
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
    private bool _hasDocument;

    public event Action? Changed;

    public MacroGraph Current => _current;

    public long Revision => _revision;

    public string? Path { get; private set; }

    public bool IsDirty { get; private set; }

    public bool HasDocument => _hasDocument;

    public void Load(MacroGraph graph)
    {
        ArgumentNullException.ThrowIfNull(graph);
        _current = graph;
        _revision++;
        _hasDocument = true;
        IsDirty = true;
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
        _hasDocument = true;
        IsDirty = true;
        Changed?.Invoke();
        return GraphApplyResult.Applied;
    }

    public void LoadFromFile(string path)
    {
        var json = JsonNode.Parse(File.ReadAllText(path)) as JsonObject
            ?? throw new InvalidDataException("graph file is not a JSON object");
        Load(GraphFile.Read(json));
        Path = System.IO.Path.GetFullPath(path);
        IsDirty = false;
    }

    public void SaveToFile(string path)
    {
        File.WriteAllText(path, _current.ToJson().ToJsonString());
        Path = System.IO.Path.GetFullPath(path);
        IsDirty = false;
    }

    public void Save()
    {
        if (Path is null)
        {
            throw new InvalidOperationException("graph has no file path");
        }

        SaveToFile(Path);
    }

    public void Discard()
    {
        if (Path is not null)
        {
            LoadFromFile(Path);
            return;
        }

        Clear();
    }

    public void Clear()
    {
        _current = new MacroGraph();
        _revision++;
        _hasDocument = false;
        Path = null;
        IsDirty = false;
        Changed?.Invoke();
    }
}
