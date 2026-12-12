using System;
using System.Collections.Generic;
using System.Text.Json.Nodes;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.ValueEditing;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Editor;

/// <summary>The value window's answer to the graph page, with the value the file would keep.</summary>
internal sealed record GraphValueOutcome(
    bool Closed,
    bool Applied,
    EditorValueSnapshot Snapshot,
    JsonNode? Value);

/// <summary>
/// The value window the graph page opens on one node parameter. The page owns the graph, so a
/// confirmed value is handed back as the JSON the file keeps rather than written here; the page
/// puts it into its own document, where undo and validation already live.
/// </summary>
internal sealed class GraphValueSession
{
    private HeadlessValueSession? _session;
    private StepParameter? _stored;
    private JsonNode? _written;

    /// <summary>Starts the picker on the parameter's current value and returns its first picture.</summary>
    public EditorValueSnapshot Open(ActionDefinition action, ActionParameter parameter, JsonNode? value,
        IReadOnlyList<VariableChoice> choices, string target)
    {
        _stored = StepParameter.FromJson(parameter.Name, value, action);
        _written = null;
        var picker = new ValuePickerViewModel(_stored.Written, choices, parameter.ValueForm, target);
        _session = new HeadlessValueSession(picker, expression =>
        {
            _written = new StepParameter
            {
                Name = parameter.Name,
                Kind = _stored.Kind,
                Written = expression,
                Jitter = _stored.Jitter,
            }.ToJson();
        }, () => { });
        return _session.Snapshot();
    }

    /// <summary>One key from the picker, translated into its headless command.</summary>
    public EditorValueSnapshot Execute(EditorValueKeyCommand command)
        => Required().Execute(new ValueEditorCommand(
            command.Action,
            Token: command.Token,
            Name: command.Name,
            Sign: command.Sign,
            Group: command.Group,
            Text: command.Text,
            Path: command.Path,
            Target: command.Target,
            After: command.After,
            Number: command.Number,
            Direction: command.Direction,
            At: command.At,
            Width: command.Width,
            Append: command.Append));

    /// <summary>Applies the built value and reports whether the picker has now closed.</summary>
    public GraphValueOutcome Confirm()
    {
        var outcome = Required().Confirm();
        var value = _written;
        if (outcome.Closed)
        {
            _session = null;
        }

        return new GraphValueOutcome(outcome.Closed, outcome.Applied, outcome.Snapshot, value);
    }

    /// <summary>Leaves the parameter as it was and reports the picker closed.</summary>
    public GraphValueOutcome Cancel()
    {
        var outcome = Required().Cancel();
        _session = null;
        return new GraphValueOutcome(true, false, outcome.Snapshot, null);
    }

    private HeadlessValueSession Required()
        => _session ?? throw new InvalidOperationException("no value window is open");
}
