using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>
/// One recording command. `Kind` is start, state, stop or option; an option names the `Field` it
/// changes and the `Value` it takes.
/// </summary>
[BridgeContract]
public sealed record GraphRecordCommand(string Kind, string? Field = null, string? Value = null);

/// <summary>What a recording is doing, with the open workflow's recording options.</summary>
[BridgeContract]
public sealed record GraphRecordState(bool Recording, int Captured, EditorRecordingSnapshot? Options);

/// <summary>One workflow of the project a call node may name.</summary>
[BridgeContract]
public sealed record GraphSubflowSnapshot(
    string Name,
    string Description,
    string Group,
    int Parameters,
    int Results);

/// <summary>One public Subflow of the library: its id, version and where it is kept.</summary>
[BridgeContract]
public sealed record GraphPublicSubflowSnapshot(
    string Id,
    int Version,
    string Name,
    string Description,
    string Source);

/// <summary>
/// What a call node may name: the project's other workflows and the public Subflows. `Macro` is
/// the open workflow, which is left out of the list.
/// </summary>
[BridgeContract]
public sealed record GraphSubflowsSnapshot(
    string Macro,
    IReadOnlyList<GraphSubflowSnapshot> Workflows,
    IReadOnlyList<GraphPublicSubflowSnapshot> Public);

/// <summary>One Subflow command; `Kind` is import, which takes the public Subflow's `Id`, `Version` and `Source`.</summary>
[BridgeContract]
public sealed record GraphSubflowCommand(
    string Kind,
    string? Id = null,
    int Version = 0,
    string? Source = null);

/// <summary>What an import produced: the workflow name a call node names, and the list as it now stands.</summary>
[BridgeContract]
public sealed record GraphSubflowImport(string Name, GraphSubflowsSnapshot Subflows);
