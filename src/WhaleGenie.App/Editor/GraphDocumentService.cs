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

    /// <summary>The package the macro came from, when this document is a macro rather than a file.</summary>
    public string? PackagePath { get; private set; }

    /// <summary>The macro this document edits, or null for a standalone graph file.</summary>
    public MacroItem? Macro { get; private set; }

    public bool IsDirty { get; private set; }

    public bool HasDocument => _hasDocument;

    /// <summary>Whether the macro on the page is one the project does not hold yet.</summary>
    public bool IsNew { get; private set; }

    public void Load(MacroGraph graph)
    {
        ArgumentNullException.ThrowIfNull(graph);
        Macro = null;
        PackagePath = null;
        IsNew = false;
        Adopt(graph);
        IsDirty = true;
    }

    /// <summary>
    /// Points the document at a macro's graph. The macro stays attached so a save can write the
    /// graph back to the same body rather than to a loose file.
    /// </summary>
    public void LoadMacro(MacroItem macro, string? packagePath)
    {
        ArgumentNullException.ThrowIfNull(macro);
        Macro = macro;
        PackagePath = packagePath;
        Path = null;
        IsNew = false;
        Adopt(macro.Graph);
        IsDirty = false;
    }

    /// <summary>
    /// Points the document at a macro the project does not hold yet. It has a name and a graph like
    /// any other, so the page edits it and its trigger entries; the project receives it when the
    /// page saves.
    /// </summary>
    public void StartNew(MacroItem macro)
    {
        ArgumentNullException.ThrowIfNull(macro);
        Macro = macro;
        PackagePath = null;
        Path = null;
        IsNew = true;
        Adopt(macro.Graph);
        IsDirty = false;
    }

    /// <summary>The page is showing something the host has not written: there is work to lose.</summary>
    public void MarkDirty() => IsDirty = true;

    /// <summary>The host wrote what it holds, so nothing is left to lose.</summary>
    public void MarkSaved() => IsDirty = false;

    /// <summary>Replaces the graph with a draft the page just sent, without touching the revision rule.</summary>
    public void Adopt(MacroGraph graph)
    {
        ArgumentNullException.ThrowIfNull(graph);
        _current = graph;
        _revision++;
        _hasDocument = true;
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

        if (Macro is { } macro)
        {
            Adopt(macro.Graph);
            IsDirty = false;
            return;
        }

        Clear();
    }

    public void Clear()
    {
        _current = new MacroGraph();
        _revision++;
        _hasDocument = false;
        Macro = null;
        PackagePath = null;
        Path = null;
        IsNew = false;
        IsDirty = false;
        Changed?.Invoke();
    }
}
