using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>One place a variable is read: the node that reads it and the words for that node.</summary>
[BridgeContract]
public sealed record GraphVariableUseSnapshot(string NodeId, string Label);

/// <summary>One variable of the open workflow, as the inspector's variable center lists it.</summary>
[BridgeContract]
public sealed record GraphVariableSnapshot(
    string Name,
    string Display,
    string Type,
    string Origin,
    string Source,
    string Description,
    bool Persistent,
    IReadOnlyList<GraphVariableUseSnapshot> Uses);

/// <summary>
/// The variables of the open workflow: the ones its nodes read, the ones it declares itself
/// (parameters, results and local variables) and how many it could read in all.
/// </summary>
[BridgeContract]
public sealed record GraphVariablesSnapshot(
    string Macro,
    IReadOnlyList<GraphVariableSnapshot> Used,
    IReadOnlyList<GraphVariableSnapshot> Declared,
    int Readable);

/// <summary>
/// The open workflow's own settings, as the inspector shows them. `Editable` is false for a loose
/// graph file, which has no workflow behind it; `NameEditable` is false for a workflow inside a
/// package, whose name is changed where the package is.
/// </summary>
[BridgeContract]
public sealed record GraphSettingsSnapshot(
    string Macro,
    bool Editable,
    bool NameEditable,
    bool IsNew,
    string Name,
    string NameProblem,
    string Description,
    string Group,
    bool FollowInputLimit,
    int InputLimit,
    string ToggleKey,
    double DelayScale,
    IReadOnlyList<EditorMacroParameterSnapshot> Parameters,
    IReadOnlyList<EditorMacroResultSnapshot> Results);

/// <summary>
/// One edit of the open workflow's settings; `Kind` says which shape the rest has.
/// "field": `Field` is name, description, group, followInputLimit, inputLimit, toggleKey or
/// delayScale, with the new value in `Value`, `Flag` or `Number`.
/// "declaration": `Family` is parameter or result, `Action` is add, patch, remove, move, fieldAdd,
/// fieldPatch or fieldRemove, with `Index`, `Field`, `Value`, `Parts`, `FieldIndex` and `Offset`.
/// </summary>
[BridgeContract]
public sealed record GraphSettingCommand(
    string Kind,
    string? Field = null,
    string? Value = null,
    bool? Flag = null,
    double? Number = null,
    string? Family = null,
    string? Action = null,
    int Index = 0,
    int FieldIndex = 0,
    int Offset = 0,
    IReadOnlyList<EditorValuePartSnapshot>? Parts = null);
