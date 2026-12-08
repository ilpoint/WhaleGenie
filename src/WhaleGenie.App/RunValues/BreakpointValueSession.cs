using System;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Execution;
using WhaleGenie.ValueEditing;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.RunValues;

/// <summary>
/// The runtime side of writing a breakpoint's condition: it owns the value picker session a run
/// hands the page while the breakpoint is being edited, and writes the confirmed expression back
/// onto the run's breakpoint. It lives beside the run rather than in the editing layer so the
/// debugger does not name the shared picker and headless session itself; those types are still
/// the editor's one, driven here through the same small command vocabulary.
/// </summary>
internal sealed class BreakpointValueSession(RunViewModel run, RunStepViewModel row)
{
    private HeadlessValueSession? _session;

    /// <summary>Starts the picker on the breakpoint's current expression and returns its first picture.</summary>
    public EditorValueSnapshot Open()
    {
        var rule = run.BreakpointRuleOf(row);
        var picker = new ValuePickerViewModel(rule.Expression, run.Choices,
            ActionValueForm.Value, row.Label);
        _session = new HeadlessValueSession(picker, expression =>
        {
            var current = run.BreakpointRuleOf(row);
            run.SetBreakpointRule(row, new BreakpointRule
            {
                Expression = expression,
                HitTimes = current.HitTimes,
            });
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

    /// <summary>Applies the built expression and reports whether the picker has now closed.</summary>
    public EditorValueOutcome Confirm()
    {
        var outcome = Required().Confirm();
        if (outcome.Closed)
        {
            _session = null;
        }

        return outcome;
    }

    /// <summary>Leaves the breakpoint as it was and reports the picker closed.</summary>
    public EditorValueOutcome Cancel()
    {
        var session = Required();
        _session = null;
        return session.Cancel();
    }

    private HeadlessValueSession Required()
        => _session ?? throw new InvalidOperationException(Strings.Get("Run.NotLoaded"));
}
