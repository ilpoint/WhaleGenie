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
/// The trigger entries of the macro the open graph belongs to. A document that is one of the open
/// project's macros reads and writes the project's own entries. A loose graph file, a macro out of
/// a package and an empty session have no entries of their own: they read as a list with nothing in
/// it and are refused when they try to write, rather than changing a project they are not part of.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    private static readonly JsonSerializerOptions CommandOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    /// <summary>The words a refused interface hotkey left on one entry, until its next hotkey command.</summary>
    private readonly Dictionary<string, string> _hotkeyProblems = new(StringComparer.Ordinal);

    /// <summary>The words a refused end-key capture left on one entry, until its next capture.</summary>
    private readonly Dictionary<string, string> _captureProblems = new(StringComparer.Ordinal);

    /// <summary>Every trigger the open document has: the kinds a new entry may take and the entries.</summary>
    internal GraphTriggersSnapshot Triggers()
    {
        var kinds = TriggerKinds.Editable
            .Select(kind => new GraphTriggerKindSnapshot(kind.ToString(), TriggerKinds.Text(kind)))
            .ToList();
        if (ProjectMacro() is not { } macro)
        {
            return new GraphTriggersSnapshot(string.Empty, false, kinds, []);
        }

        var name = macro.Name.Trim();
        return new GraphTriggersSnapshot(macro.Name, true, kinds,
            [.. EntriesOf(name).Select(entry => SnapshotOf(entry, macro.Name))]);
    }

    /// <summary>
    /// The open document as a macro of the open project, or null when it is anything else. A macro
    /// the page started and has not saved is one of them: it carries a name and takes entries like
    /// any other, and the project receives it when the page saves.
    /// </summary>
    private MacroItem? ProjectMacro()
    {
        var macro = graphs.Macro;
        return workspace is not null && macro is not null
            && (graphs.IsNew || workspace.Macros.Contains(macro))
            ? macro
            : null;
    }

    /// <summary>The project's triggers; every writer below has checked the document is one of its macros.</summary>
    private ProjectTriggers Project => workspace!.Triggers;

    /// <summary>The entries a macro the project does not hold yet keeps until the page saves it.</summary>
    private List<TriggerEntry> PendingEntries { get; } = [];

    /// <summary>The interface hotkeys of those entries, which the project lays out when it receives them.</summary>
    private readonly Dictionary<string, string> _pendingHotkeys = new(StringComparer.Ordinal);

    /// <summary>The entries of the open macro: the project's own, or the ones a new macro keeps for now.</summary>
    private IReadOnlyList<TriggerEntry> EntriesOf(string name)
    {
        if (!graphs.IsNew)
        {
            PendingEntries.Clear();
            _pendingHotkeys.Clear();
            return Project.ForMacro(name);
        }

        return PendingEntries;
    }

    private void AddEntry(TriggerEntry entry)
    {
        if (graphs.IsNew)
        {
            PendingEntries.Add(entry);
        }
        else
        {
            Project.Entries.Add(entry);
        }
    }

    private void RemoveEntry(TriggerEntry entry)
    {
        if (graphs.IsNew)
        {
            PendingEntries.Remove(entry);
        }
        else
        {
            Project.Entries.Remove(entry);
        }
    }

    /// <summary>Lays the hotkeys a new macro's entries were given into the project, with the macro.</summary>
    private void StorePendingHotkeys()
    {
        foreach (var entry in PendingEntries.Where(entry =>
                     entry.Spec is InterfaceSpec { Window.HasTarget: true }
                     && _pendingHotkeys.TryGetValue(entry.Id, out var hotkey)
                     && hotkey.Length > 0))
        {
            Project.StoreInterfaceHotkey(((InterfaceSpec)entry.Spec).Window, _pendingHotkeys[entry.Id]);
        }

        _pendingHotkeys.Clear();
    }

    /// <summary>One edit of the open macro's trigger entries, answered with the entries as they now are.</summary>
    internal async Task<object?> Trigger(JsonElement parameters)
    {
        if (ProjectMacro() is not { } macro || parameters.ValueKind != JsonValueKind.Object)
        {
            throw NeedsTrigger();
        }

        GraphTriggerCommand command;
        try
        {
            command = parameters.Deserialize<GraphTriggerCommand>(CommandOptions) ?? throw NeedsTrigger();
        }
        catch (JsonException)
        {
            throw NeedsTrigger();
        }

        var name = macro.Name.Trim();
        if (command is GraphTriggerColorPickCommand pick)
        {
            await PickColor(pick.TriggerId, name);
        }
        else
        {
            Apply(command, name);
        }

        return Triggers();
    }

    /// <summary>One command that needs no desktop picker, written straight into the project's entry.</summary>
    private void Apply(GraphTriggerCommand command, string name)
    {
        switch (command)
        {
            case GraphTriggerAddCommand add:
                Add(add.TriggerKind.Length > 0 ? add.TriggerKind : nameof(TriggerKind.Key), name);
                break;
            case GraphTriggerRemoveCommand remove:
                RemoveEntry(Entry(remove.TriggerId, name));
                break;
            case GraphTriggerBindingCommand binding:
                Rewrite<KeySpec>(binding.TriggerId, name, "a key",
                    key => key with { Binding = binding.Binding.Trim() });
                break;
            case GraphTriggerLoopCommand loop:
                Loop(loop.TriggerId, name, loop.Loop);
                break;
            case GraphTriggerOnceCommand once:
                Once(once.TriggerId, name, once.Once);
                break;
            case GraphTriggerEnabledCommand enabled:
                Entry(enabled.TriggerId, name).IsEnabled = enabled.Enabled;
                break;
            case GraphTriggerFieldCommand edit:
                Field(edit, name);
                break;
            case GraphTriggerHotstringCommand hotstring:
                Rewrite<HotstringSpec>(hotstring.TriggerId, name, "a hotstring",
                    spec => spec with { Abbreviation = Shorten(hotstring.Value) });
                break;
            case GraphTriggerHotstringEndKeyCommand endKey:
                SetEndKey(endKey.TriggerId, name, endKey.Value, endKey.Checked);
                break;
            case GraphTriggerHotstringEndResetCommand endReset:
                ResetEndKeys(endReset.TriggerId, name);
                break;
            case GraphTriggerHotstringEndCaptureCommand endCapture:
                CaptureEndKey(endCapture.TriggerId, name, endCapture.Character);
                break;
            case GraphTriggerInterfaceHotkeyCommand hotkey:
                SetInterfaceHotkey(hotkey.TriggerId, name, hotkey.Binding);
                break;
            case GraphTriggerInterfaceHotkeyClearCommand clear:
                ClearInterfaceHotkey(clear.TriggerId, name);
                break;
            case GraphTriggerIdleCommand idle:
                Rewrite<IdleSpec>(idle.TriggerId, name, "an idle",
                    spec => spec with { Seconds = Seconds(idle.Value) });
                break;
            default:
                throw NeedsTrigger();
        }
    }

    /// <summary>One entry of this macro, by the id the page holds.</summary>
    private TriggerEntry Entry(string id, string name)
    {
        if (id is not { Length: > 0 })
        {
            throw NeedsTrigger();
        }

        return EntriesOf(name).FirstOrDefault(entry =>
                   string.Equals(entry.Id, id, StringComparison.Ordinal))
               ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
                   "the macro has no trigger " + id);
    }

    /// <summary>Rewrites the settings of one entry of this macro, which has to be of the named kind.</summary>
    private void Rewrite<TSpec>(string id, string name, string words, Func<TSpec, TSpec> change)
        where TSpec : TriggerSpec
    {
        var entry = Entry(id, name);
        if (entry.Spec is not TSpec spec)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                "trigger " + id + " is not " + words + " trigger");
        }

        entry.Spec = change(spec);
    }

    /// <summary>
    /// Adds one entry of the named kind. A wheel position and a menu cell are placed by the project
    /// rather than chosen here: the first empty wheel position of this macro, and the cell after the
    /// one placed last. A menu with no cell left is refused; a full wheel has nothing to add.
    /// </summary>
    private void Add(string kind, string name)
    {
        if (!Enum.TryParse<TriggerKind>(kind, ignoreCase: true, out var parsed))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, "unknown trigger kind " + kind);
        }

        if (parsed == TriggerKind.Wheel)
        {
            var reserved = EntriesOf(name).Select(entry => entry.Spec).OfType<WheelSpec>().ToList();
            if (Project.Wheel.FirstEmptyPlacement(reserved) is { } placement)
            {
                AddEntry(new TriggerEntry
                {
                    Id = placement.TriggerId,
                    Spec = placement,
                    MacroName = name,
                    IsEnabled = true,
                });
            }

            return;
        }

        if (parsed == TriggerKind.Menu)
        {
            if (Project.NextFreeMenuCell() is not { } cell)
            {
                throw new BridgeFailureException(BridgeErrors.BadArgument, "the menu has no free cell");
            }

            AddEntry(new TriggerEntry
            {
                Spec = new MenuSpec(cell.PageId, cell.Row, cell.Column),
                MacroName = name,
                IsEnabled = true,
            });
            return;
        }

        AddEntry(new TriggerEntry
        {
            Spec = TriggerKinds.Default(parsed),
            MacroName = name,
            IsEnabled = true,
        });
    }

    /// <summary>How one entry repeats. Only a kind with a state that can be held has a loop mode.</summary>
    private void Loop(string id, string name, string loop)
    {
        var entry = Entry(id, name);
        if (!TriggerKinds.SupportsLoop(entry.Kind))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                "trigger " + id + " has no loop mode");
        }

        var parsed = EnumOf<MacroLoop>(loop, "trigger loop");
        entry.Spec = entry.Spec switch
        {
            KeySpec key => key with { Loop = parsed },
            ColorSpec colour => colour with { Loop = parsed },
            WindowSpec window => window with { Loop = parsed },
            _ => entry.Spec,
        };
    }

    /// <summary>Whether one entry is spent after a single run. A kind that cannot be spent keeps its settings.</summary>
    private void Once(string id, string name, bool once)
    {
        var entry = Entry(id, name);
        entry.Spec = entry.Spec switch
        {
            KeySpec key => key with { Once = once },
            ColorSpec colour => colour with { Once = once },
            TimerSpec timer => timer with { Once = once },
            FileSpec file => file with { Once = once },
            ProcessSpec process => process with { Once = once },
            WindowSpec window => window with { Once = once },
            IdleSpec idle => idle with { Once = once },
            _ => entry.Spec,
        };
    }
}
