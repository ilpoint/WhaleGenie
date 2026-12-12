using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace WhaleGenie.Contracts;

/// <summary>One edit of a trigger entry. The discriminator is the command's kind.</summary>
[BridgeContract]
[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(GraphTriggerAddCommand), "add")]
[JsonDerivedType(typeof(GraphTriggerRemoveCommand), "remove")]
[JsonDerivedType(typeof(GraphTriggerBindingCommand), "binding")]
[JsonDerivedType(typeof(GraphTriggerLoopCommand), "loop")]
[JsonDerivedType(typeof(GraphTriggerOnceCommand), "once")]
[JsonDerivedType(typeof(GraphTriggerEnabledCommand), "enabled")]
[JsonDerivedType(typeof(GraphTriggerFieldCommand), "field")]
[JsonDerivedType(typeof(GraphTriggerColorPickCommand), "colorPick")]
[JsonDerivedType(typeof(GraphTriggerHotstringCommand), "hotstring")]
[JsonDerivedType(typeof(GraphTriggerHotstringEndKeyCommand), "hotstringEndKey")]
[JsonDerivedType(typeof(GraphTriggerHotstringEndResetCommand), "hotstringEndReset")]
[JsonDerivedType(typeof(GraphTriggerHotstringEndCaptureCommand), "hotstringEndCapture")]
[JsonDerivedType(typeof(GraphTriggerInterfaceHotkeyCommand), "interfaceHotkey")]
[JsonDerivedType(typeof(GraphTriggerInterfaceHotkeyClearCommand), "interfaceHotkeyClear")]
[JsonDerivedType(typeof(GraphTriggerIdleCommand), "idle")]
public abstract record GraphTriggerCommand;

/// <summary>Add one trigger entry of the named kind.</summary>
[BridgeContract]
public sealed record GraphTriggerAddCommand(string TriggerKind) : GraphTriggerCommand;

/// <summary>Remove one trigger entry.</summary>
[BridgeContract]
public sealed record GraphTriggerRemoveCommand(string TriggerId) : GraphTriggerCommand;

/// <summary>Bind the trigger to a key.</summary>
[BridgeContract]
public sealed record GraphTriggerBindingCommand(string TriggerId, string Binding) : GraphTriggerCommand;

/// <summary>How the trigger repeats.</summary>
[BridgeContract]
public sealed record GraphTriggerLoopCommand(string TriggerId, string Loop) : GraphTriggerCommand;

/// <summary>Whether the trigger only fires once per session.</summary>
[BridgeContract]
public sealed record GraphTriggerOnceCommand(string TriggerId, bool Once) : GraphTriggerCommand;

/// <summary>Whether the trigger entry is enabled.</summary>
[BridgeContract]
public sealed record GraphTriggerEnabledCommand(string TriggerId, bool Enabled) : GraphTriggerCommand;

/// <summary>
/// One field of a trigger whose fields are read by family: timer, file, process, hotstring option,
/// colour, window or interface.
/// </summary>
[BridgeContract]
public sealed record GraphTriggerFieldCommand(
    string TriggerId, string Family, string Field, string Value) : GraphTriggerCommand;

/// <summary>Read a colour from the desktop and write it into the trigger.</summary>
[BridgeContract]
public sealed record GraphTriggerColorPickCommand(string TriggerId) : GraphTriggerCommand;

/// <summary>The typed text of a hotstring trigger.</summary>
[BridgeContract]
public sealed record GraphTriggerHotstringCommand(string TriggerId, string Value) : GraphTriggerCommand;

/// <summary>One end key of a hotstring trigger.</summary>
[BridgeContract]
public sealed record GraphTriggerHotstringEndKeyCommand(
    string TriggerId, string Value, bool Checked) : GraphTriggerCommand;

/// <summary>Reset the end keys to their defaults.</summary>
[BridgeContract]
public sealed record GraphTriggerHotstringEndResetCommand(string TriggerId) : GraphTriggerCommand;

/// <summary>Capture the next typed character as an end key.</summary>
[BridgeContract]
public sealed record GraphTriggerHotstringEndCaptureCommand(
    string TriggerId, string Character) : GraphTriggerCommand;

/// <summary>The hotkey the interface trigger listens for.</summary>
[BridgeContract]
public sealed record GraphTriggerInterfaceHotkeyCommand(
    string TriggerId, string Binding) : GraphTriggerCommand;

/// <summary>Clear the interface trigger's hotkey.</summary>
[BridgeContract]
public sealed record GraphTriggerInterfaceHotkeyClearCommand(string TriggerId) : GraphTriggerCommand;

/// <summary>How long the machine must be idle before an idle trigger fires.</summary>
[BridgeContract]
public sealed record GraphTriggerIdleCommand(string TriggerId, string Value) : GraphTriggerCommand;

/// <summary>One trigger kind a new entry may choose.</summary>
[BridgeContract]
public sealed record GraphTriggerKindSnapshot(string Value, string Label);

/// <summary>One end key of a hotstring trigger.</summary>
[BridgeContract]
public sealed record GraphHotstringEndKeySnapshot(
    string Value, string Label, bool Checked, bool IsCustom);

/// <summary>One trigger entry of the macro.</summary>
[BridgeContract]
public sealed record GraphTriggerSnapshot(
    string Id, string Kind, string KindLabel, string Summary,
    bool Enabled, string Binding, string Loop, bool Once, string TimerMode, string Time,
    string Interval, string Unit, string FilePath, string FileChange, string FileFilter,
    bool FileSubfolders, string ProcessName, string ProcessChange, string HotstringText,
    string ColorMatch, string ColorHex, string ColorTolerance, string ColorX, string ColorY,
    bool FollowCursor, string IdleSeconds, string WindowTitle, string WindowProcess,
    string WindowClass, string WindowHow, string WindowChange, string InterfaceTitle,
    string InterfaceProcess, string InterfaceHow, bool WindowCaseSensitive, bool WindowTrim,
    bool WindowMultiline, string HotstringEndChars, bool HotstringCaseSensitive,
    bool HotstringInsideWord, bool HotstringRequireEnd, bool HotstringEraseTyped,
    bool HotstringKeepEnd, int HotstringMaximumLength,
    IReadOnlyList<GraphHotstringEndKeySnapshot> HotstringEndKeys,
    string HotstringEndCaptureProblem, string InterfaceHotkey, string InterfaceHotkeyProblem,
    IReadOnlyList<string> InterfaceGroupMembers, bool HasLoop = false);

/// <summary>
/// The trigger entries of the open document: which macro they belong to, whether this page may
/// change them, the kinds a new entry may take and the entries themselves.
/// </summary>
[BridgeContract]
public sealed record GraphTriggersSnapshot(
    string Macro, bool Editable,
    IReadOnlyList<GraphTriggerKindSnapshot> Kinds,
    IReadOnlyList<GraphTriggerSnapshot> Entries);
