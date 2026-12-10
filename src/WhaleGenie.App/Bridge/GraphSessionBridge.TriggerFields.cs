using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

/// <summary>
/// What each kind of trigger entry holds and how one field of it is written: the settings a kind
/// carries, the end keys of a typed abbreviation, the hotkey of a floating-button group, the
/// colour a picker reads back and the snapshot the page draws its nodes from.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    /// <summary>One field of one family of entry; a family or a field it does not have is refused.</summary>
    private void Field(GraphTriggerFieldCommand edit, string name)
    {
        if (edit.Field.Length == 0)
        {
            throw NeedsTrigger();
        }

        switch (edit.Family)
        {
            case "timer":
                Rewrite<TimerSpec>(edit.TriggerId, name, "a timer", spec => edit.Field switch
                {
                    "mode" => spec with { Mode = EnumOf<ScheduleMode>(edit.Value, "timer mode") },
                    "time" => spec with { Time = edit.Value.Trim() },
                    "interval" => spec with { Interval = Interval(edit.Value) },
                    "unit" => spec with { Unit = EnumOf<ScheduleUnit>(edit.Value, "timer unit") },
                    _ => throw Unknown("timer field", edit.Field),
                });
                break;
            case "file":
                Rewrite<FileSpec>(edit.TriggerId, name, "a file", spec => edit.Field switch
                {
                    "path" => spec with { Path = edit.Value.Trim() },
                    "change" => spec with { Change = EnumOf<FileChangeKind>(edit.Value, "file change") },
                    "filter" => spec with { Filter = Filter(edit.Value) },
                    "subfolders" => spec with { Subfolders = Flag(edit.Value) },
                    _ => throw Unknown("file field", edit.Field),
                });
                break;
            case "process":
                Rewrite<ProcessSpec>(edit.TriggerId, name, "a process", spec => edit.Field switch
                {
                    "name" => spec with { Name = edit.Value.Trim() },
                    "change" => spec with
                    {
                        Change = EnumOf<ProcessChangeKind>(edit.Value, "process change"),
                    },
                    _ => throw Unknown("process field", edit.Field),
                });
                break;
            case "hotstringOption":
                Rewrite<HotstringSpec>(edit.TriggerId, name, "a hotstring", spec => edit.Field switch
                {
                    "endChars" => spec with { EndChars = edit.Value },
                    "caseSensitive" => spec with { CaseSensitive = Yes(edit.Value) },
                    "insideWord" => spec with { InsideWord = Yes(edit.Value) },
                    "requireEnd" => spec with { RequireEndChar = Yes(edit.Value) },
                    "eraseTyped" => spec with { EraseTyped = Yes(edit.Value) },
                    "keepEnd" => spec with { KeepEndChar = Yes(edit.Value) },
                    _ => throw Unknown("hotstring option", edit.Field),
                });
                break;
            case "color":
                Rewrite<ColorSpec>(edit.TriggerId, name, "a colour", spec => edit.Field switch
                {
                    "match" => spec with
                    {
                        Match = EnumOf<ColorMatchCondition>(edit.Value, "colour match"),
                    },
                    "hex" => spec with { Hex = edit.Value.Trim() },
                    "tolerance" => spec with { Tolerance = Number(edit.Value) },
                    "x" => spec with { X = Number(edit.Value) },
                    "y" => spec with { Y = Number(edit.Value) },
                    "follow" => spec with { FollowCursor = Flag(edit.Value) },
                    _ => throw Unknown("colour field", edit.Field),
                });
                break;
            case "window":
                Rewrite<WindowSpec>(edit.TriggerId, name, "a window", spec => edit.Field switch
                {
                    "handle" => spec with
                    {
                        Target = spec.Target with { Handle = HandleOf(edit.Value) },
                    },
                    "change" => spec with
                    {
                        Change = EnumOf<WindowChangeKind>(edit.Value, "window change"),
                    },
                    _ => spec with { Target = Rule(spec.Target, edit.Field, edit.Value) },
                });
                break;
            case "interface":
                Rewrite<InterfaceSpec>(edit.TriggerId, name, "an interface",
                    spec => spec with { Window = Rule(spec.Window, edit.Field, edit.Value) });
                break;
            default:
                throw NeedsTrigger();
        }
    }

    /// <summary>
    /// The window rule with one field rewritten. The comparison is kept under the one spelling the
    /// project stores, so a rule written by this form and one written by the older field stay one
    /// group instead of splitting the panel's place in two.
    /// </summary>
    private static WindowRule Rule(WindowRule rule, string field, string value) => field switch
    {
        "title" => rule with { Title = value },
        "process" => rule with { Process = value },
        "class" => rule with { ClassName = value },
        "how" => rule with { How = ProjectTriggers.CanonicalHow(value) },
        "caseSensitive" => rule with { CaseSensitive = Flag(value) },
        "trim" => rule with { Trim = Flag(value) },
        "multiline" => rule with { Multiline = Flag(value) },
        _ => throw Unknown("rule field", field),
    };

    /// <summary>Switches one end key of a hotstring on or off; a key the entry does not offer is refused.</summary>
    private void SetEndKey(string id, string name, string value, bool checkedState)
    {
        var entry = Entry(id, name);
        if (!EndKeyOptions(entry.Spec).Any(option =>
                string.Equals(option.Value, value, StringComparison.Ordinal)))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                "the hotstring has no end key " + value);
        }

        if (entry.Spec is not HotstringSpec hotstring)
        {
            return;
        }

        var selected = HotstringCharacters.ParseEndChars(hotstring.EndChars)
            .ToHashSet(StringComparer.Ordinal);
        if (checkedState)
        {
            selected.Add(value);
        }
        else
        {
            selected.Remove(value);
        }

        entry.Spec = hotstring with { EndChars = HotstringCharacters.WriteEndChars(selected) };
    }

    /// <summary>Puts the end keys of a hotstring back to the ones a new entry starts with.</summary>
    private void ResetEndKeys(string id, string name)
    {
        var entry = Entry(id, name);
        if (entry.Spec is HotstringSpec hotstring)
        {
            entry.Spec = hotstring with { EndChars = HotstringCharacters.DefaultEndChars };
        }
    }

    /// <summary>
    /// Takes the next typed character as an end key. A key that is not one literal character leaves
    /// the settings alone and the entry carries the words that say so.
    /// </summary>
    private void CaptureEndKey(string id, string name, string character)
    {
        var entry = Entry(id, name);
        if (character is not { Length: 1 } || !HotstringCharacters.IsAllowed(character[0]))
        {
            _captureProblems[entry.Id] = Strings.Get("Editor.HotstringEndCaptureInvalid");
            return;
        }

        _captureProblems.Remove(entry.Id);
        if (entry.Spec is HotstringSpec hotstring)
        {
            entry.Spec = hotstring with
            {
                EndChars = HotstringCharacters.WriteEndChars(
                    HotstringCharacters.ParseEndChars(hotstring.EndChars).Append(character)),
            };
        }
    }

    /// <summary>
    /// The key that arms and disarms the group of floating buttons this entry belongs to. A key the
    /// hook cannot read is refused here rather than saved and found dead at the first press: the
    /// group keeps the key it had and the entry carries the words that say so.
    /// </summary>
    private void SetInterfaceHotkey(string id, string name, string binding)
    {
        var entry = Entry(id, name);
        if (entry.Spec is not InterfaceSpec face)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                "trigger " + id + " is not an interface trigger");
        }

        var text = binding.Trim();
        if (text.Length > 0 && !HotkeyBinding.IsSupported(text))
        {
            _hotkeyProblems[entry.Id] = Strings.Get("Editor.InterfaceHotkeyUnsupported");
            return;
        }

        _hotkeyProblems.Remove(entry.Id);
        if (graphs.IsNew)
        {
            // The project lays its groups out when it receives the macro; until then the key is kept here.
            if (text.Length > 0)
            {
                _pendingHotkeys[entry.Id] = text;
            }
            else
            {
                _pendingHotkeys.Remove(entry.Id);
            }
        }
        else if (face.Window.HasTarget)
        {
            Project.StoreInterfaceHotkey(face.Window, text);
        }
    }

    /// <summary>Drops the key of this entry's group; an entry that names no window has none to drop.</summary>
    private void ClearInterfaceHotkey(string id, string name)
    {
        var entry = Entry(id, name);
        _hotkeyProblems.Remove(entry.Id);
        if (graphs.IsNew)
        {
            _pendingHotkeys.Remove(entry.Id);
        }
        else if (entry.Spec is InterfaceSpec { Window.HasTarget: true } face)
        {
            Project.StoreInterfaceHotkey(face.Window, string.Empty);
        }
    }

    /// <summary>
    /// Reads a colour from the desktop and writes it into the entry. A picker that is dismissed, or
    /// an answer that is not a colour, leaves the entry as it was.
    /// </summary>
    private async Task PickColor(string id, string name)
    {
        if (pickers is null)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Editor.PickUnavailable"));
        }

        var entry = Entry(id, name);
        if (entry.Spec is not ColorSpec colour)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                "trigger " + id + " is not a colour trigger");
        }

        var result = await pickers.PickAsync(GraphPick.Request(GraphPickKind.Color, null));
        if (result.Chosen && PixelColor.TryParse(result.Colour, out var picked))
        {
            entry.Spec = colour with { Hex = picked.ToHex() };
        }
    }

    /// <summary>One entry as the page reads it, with the fields the old drawer only filled for the selected one.</summary>
    private GraphTriggerSnapshot SnapshotOf(TriggerEntry entry, string name)
    {
        var spec = entry.Spec;
        var face = spec as InterfaceSpec;
        var hotkey = face is not { Window.HasTarget: true }
            ? string.Empty
            : graphs.IsNew
                ? _pendingHotkeys.GetValueOrDefault(entry.Id, string.Empty)
                : Project.LayoutFor(face.Window).ToggleHotkey;
        return new GraphTriggerSnapshot(
            entry.Id,
            entry.Kind.ToString(),
            entry.KindLabel,
            entry.Summary,
            entry.IsEnabled,
            spec is KeySpec key ? key.Binding : string.Empty,
            spec is KeySpec pressed ? pressed.Loop.ToString()
                : spec is ColorSpec colourLoop ? colourLoop.Loop.ToString()
                : spec is WindowSpec windowLoop ? windowLoop.Loop.ToString()
                : string.Empty,
            TriggerKinds.RunsOnce(spec),
            spec is TimerSpec timer ? timer.Mode.ToString() : string.Empty,
            spec is TimerSpec timed ? timed.Time : string.Empty,
            spec is TimerSpec interval ? interval.Interval.ToString(CultureInfo.InvariantCulture) : string.Empty,
            spec is TimerSpec unit ? unit.Unit.ToString() : string.Empty,
            spec is FileSpec file ? file.Path : string.Empty,
            spec is FileSpec change ? change.Change.ToString() : string.Empty,
            spec is FileSpec filter ? filter.Filter : string.Empty,
            spec is FileSpec folders && folders.Subfolders,
            spec is ProcessSpec process ? process.Name : string.Empty,
            spec is ProcessSpec processChange ? processChange.Change.ToString() : string.Empty,
            spec is HotstringSpec hotstring ? hotstring.Abbreviation : string.Empty,
            spec is ColorSpec colour ? colour.Match.ToString() : string.Empty,
            spec is ColorSpec hex ? hex.Hex : string.Empty,
            spec is ColorSpec tolerance
                ? tolerance.Tolerance.ToString(CultureInfo.InvariantCulture)
                : string.Empty,
            spec is ColorSpec point ? point.X.ToString(CultureInfo.InvariantCulture) : string.Empty,
            spec is ColorSpec pointY ? pointY.Y.ToString(CultureInfo.InvariantCulture) : string.Empty,
            spec is ColorSpec follow && follow.FollowCursor,
            spec is IdleSpec idle ? idle.Seconds.ToString(CultureInfo.InvariantCulture) : string.Empty,
            spec is WindowSpec window ? window.Target.Title : string.Empty,
            spec is WindowSpec processWindow ? processWindow.Target.Process : string.Empty,
            spec is WindowSpec classWindow ? classWindow.Target.ClassName
                : spec is InterfaceSpec interfaceClass ? interfaceClass.Window.ClassName
                : string.Empty,
            spec is WindowSpec howWindow ? howWindow.Target.How.ToString() : string.Empty,
            spec is WindowSpec changeWindow ? changeWindow.Change.ToString() : string.Empty,
            spec is InterfaceSpec faceTitle ? faceTitle.Window.Title : string.Empty,
            spec is InterfaceSpec faceProcess ? faceProcess.Window.Process : string.Empty,
            spec is InterfaceSpec faceHow ? faceHow.Window.How.ToString() : string.Empty,
            RuleOf(spec)?.CaseSensitive == true,
            RuleOf(spec)?.Trim == true,
            RuleOf(spec)?.Multiline == true,
            spec is HotstringSpec ends ? ends.EndChars : string.Empty,
            spec is HotstringSpec casing && casing.CaseSensitive,
            spec is HotstringSpec inside && inside.InsideWord,
            spec is HotstringSpec requiring && requiring.RequireEndChar,
            spec is HotstringSpec erasing && erasing.EraseTyped,
            spec is HotstringSpec keeping && keeping.KeepEndChar,
            HotstringCharacters.MaximumLength,
            [.. EndKeyOptions(spec).Select(option => new GraphHotstringEndKeySnapshot(
                option.Value, option.Label, option.Checked, option.IsCustom))],
            _captureProblems.GetValueOrDefault(entry.Id, string.Empty),
            hotkey,
            face is null ? string.Empty : HotkeyProblem(entry, hotkey),
            GroupMembers(face, name),
            TriggerKinds.SupportsLoop(entry.Kind));
    }

    /// <summary>
    /// The rule a window-shaped entry recognises its window by: the trigger that watches a window
    /// and the group that floats buttons beside one keep the same shape.
    /// </summary>
    private static WindowRule? RuleOf(TriggerSpec spec) => spec switch
    {
        WindowSpec window => window.Target,
        InterfaceSpec face => face.Window,
        _ => null,
    };

    /// <summary>
    /// The end keys one entry offers: the standard ones in their own order, then whatever else its
    /// settings hold, each with whether it is switched on. Only a hotstring has settings of its own;
    /// anything else offers the ones a new entry starts with.
    /// </summary>
    private static IEnumerable<(string Value, string Label, bool Checked, bool IsCustom)> EndKeyOptions(
        TriggerSpec spec)
    {
        var selected = HotstringCharacters.ParseEndChars(
            spec is HotstringSpec hotstring ? hotstring.EndChars : HotstringCharacters.DefaultEndChars);
        var standard = HotstringCharacters.EndKeyChoices
            .Select(choice => choice.Value)
            .ToHashSet(StringComparer.Ordinal);
        return HotstringCharacters.EndKeyChoices
            .Select(choice => (Value: choice.Value, Label: choice.Name,
                Checked: selected.Contains(choice.Value), IsCustom: false))
            .Concat(selected.Where(value => !standard.Contains(value)).Order(StringComparer.Ordinal)
                .Select(value => (Value: value, Label: HotstringCharacters.Display(value),
                    Checked: true, IsCustom: true)));
    }

    /// <summary>The macros that float beside the window this entry names, in the words the panel shows.</summary>
    private IReadOnlyList<string> GroupMembers(InterfaceSpec? face, string name)
    {
        if (face is null || !face.Window.HasTarget)
        {
            return [];
        }

        if (graphs.IsNew)
        {
            // The project holds no entry of this macro yet, so its group is this macro alone.
            return name.Length > 0 ? [name] : [];
        }

        var members = InterfaceMemberResolver
            .Resolve(Project.GroupedInterfaceEntries(face.Window), workspace!.Macros)
            .Select(member => member.Display)
            .ToList();
        if (name.Length > 0 && !members.Contains(name, StringComparer.OrdinalIgnoreCase))
        {
            members.Add(name);
        }

        return members;
    }

    /// <summary>Why the interface hotkey of one entry cannot stand, or nothing when it does.</summary>
    private string HotkeyProblem(TriggerEntry entry, string hotkey)
        => _hotkeyProblems.TryGetValue(entry.Id, out var refused) ? refused
            : hotkey.Length > 0 && !HotkeyBinding.IsSupported(hotkey)
                ? Strings.Get("Editor.InterfaceHotkeyUnsupported")
                : string.Empty;

    private static BridgeFailureException NeedsTrigger()
        => new(BridgeErrors.BadArgument, Strings.Get("Bridge.EditorNeedsTrigger"));

    private static BridgeFailureException Unknown(string what, string value)
        => new(BridgeErrors.BadArgument, "unknown " + what + " " + value);

    private static TEnum EnumOf<TEnum>(string value, string what) where TEnum : struct, Enum
        => Enum.TryParse<TEnum>(value, ignoreCase: true, out var parsed) ? parsed
            : throw Unknown(what, value);

    private static bool Flag(string value) => bool.TryParse(value, out var flag) && flag;

    private static bool Yes(string value)
        => string.Equals(value, "true", StringComparison.OrdinalIgnoreCase);

    private static int Number(string value)
        => int.TryParse(value.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var number)
            ? number
            : 0;

    private static long HandleOf(string value)
        => long.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var handle)
            ? handle
            : 0;

    private static string Filter(string value) => value.Trim() is { Length: > 0 } filter ? filter : "*";

    private static int Interval(string value)
        => int.TryParse(value, out var interval) ? Math.Max(1, interval) : 1;

    private static int Seconds(string value)
        => int.TryParse(value, out var seconds) ? Math.Max(1, seconds) : 60;

    private static string Shorten(string value)
        => value.Length > HotstringCharacters.MaximumLength
            ? value[..HotstringCharacters.MaximumLength]
            : value;
}
