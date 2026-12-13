using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Models;

/// <summary>
/// One disagreement between the two catalogues, located well enough to fix: which action, which
/// parameter or result inside it, and what is wrong.
///
/// The two files answer different questions — the engine's semantics say what a step does, the
/// display file says what a person reads — and every action needs both halves. A missing half used to
/// stop the program at the first one it met, which says which line to fix only if that line happens
/// to be the first; the report says all of them.
/// </summary>
public sealed record ActionContractIssue(string Kind, string Action, string? Field, string Detail)
{
    /// <summary>How the issue reads in a log or a failure message.</summary>
    public override string ToString()
        => Field is { Length: > 0 }
            ? $"{Kind} {Action}.{Field}: {Detail}"
            : $"{Kind} {Action}: {Detail}";
}

/// <summary>
/// One parameter as the display file names it: the name, and the editor kind it asks for when the
/// obvious one would be wrong. An empty kind means the shape of the value decides.
/// </summary>
public sealed record ActionContractParameter(string Name, string Kind);

/// <summary>One action as the display file has it, cut down to what a contract check reads.</summary>
public sealed record ActionContractDisplay(
    string Key, IReadOnlyList<ActionContractParameter> Parameters, IReadOnlyList<string> Returns,
    IReadOnlyList<string> Ports, IReadOnlyList<string> Outputs, IReadOnlyList<string> Summary);

/// <summary>
/// What the engine's catalogue and the display catalogue say about each other. The engine names
/// every field and result; the display file adds what a person sees and may say nothing at all. So
/// what is checked here is that nothing the display file says is about something that is not there,
/// and that what it does say is a control the editor has — not that every field was mentioned, which
/// would make the display file repeat the engine's list.
/// </summary>
public static class ActionContract
{
    /// <summary>Every way the two lists disagree, in the order the display file would be read.</summary>
    public static IReadOnlyList<ActionContractIssue> Check(
        IReadOnlyList<ActionSemantics> semantics, IReadOnlyList<ActionContractDisplay> display)
    {
        var issues = new List<ActionContractIssue>();
        var byKey = new Dictionary<string, ActionSemantics>(StringComparer.Ordinal);
        foreach (var action in semantics)
        {
            if (!byKey.TryAdd(action.Key, action))
            {
                issues.Add(new ActionContractIssue("DuplicateAction", action.Key, null,
                    "the engine's catalogue has this action key twice"));
            }
        }

        var shownKeys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var shown in display)
        {
            if (!shownKeys.Add(shown.Key))
            {
                issues.Add(new ActionContractIssue("DuplicateAction", shown.Key, null,
                    "the display catalogue has this action key twice"));
                continue;
            }

            if (!byKey.TryGetValue(shown.Key, out var facts))
            {
                // A display entry with nothing behind it is a row a person can read and a step that
                // cannot exist: it shows up in the picker and fails when it is added.
                issues.Add(new ActionContractIssue("OrphanAction", shown.Key, null,
                    "the display catalogue has it and the engine's catalogue does not"));
                continue;
            }

            CheckParameters(facts, shown, issues);
            CheckReturns(facts, shown, issues);
            CheckEditorContract(facts, shown, issues);
        }

        foreach (var facts in semantics.Where(action => !shownKeys.Contains(action.Key)))
        {
            issues.Add(new ActionContractIssue("MissingAction", facts.Key, null,
                "the engine's catalogue has it and the display catalogue does not"));
        }

        return issues;
    }

    private static void CheckParameters(ActionSemantics facts, ActionContractDisplay shown,
        List<ActionContractIssue> issues)
    {
        var known = new HashSet<string>(StringComparer.Ordinal);
        foreach (var parameter in facts.Parameters)
        {
            known.Add(parameter.Name);
        }

        var shownNames = new HashSet<string>(StringComparer.Ordinal);
        foreach (var parameter in shown.Parameters)
        {
            if (!shownNames.Add(parameter.Name))
            {
                issues.Add(new ActionContractIssue("DuplicateParameter", facts.Key, parameter.Name,
                    "the display catalogue names this parameter twice"));
                continue;
            }

            if (!known.Contains(parameter.Name))
            {
                issues.Add(new ActionContractIssue("OrphanParameter", facts.Key, parameter.Name,
                    "the display catalogue has it and the engine's catalogue does not"));
                continue;
            }

            // The kind decides which control the form draws, so an override that parses to nothing
            // is a field the editor cannot lay out at all — said here rather than at the first click.
            if (parameter.Kind.Length > 0
                && !Enum.TryParse<ActionParameterKind>(parameter.Kind, ignoreCase: true, out _))
            {
                issues.Add(new ActionContractIssue("UnknownKind", facts.Key, parameter.Name,
                    $"the display catalogue asks for the editor kind \"{parameter.Kind}\", "
                    + "which the editor does not have"));
            }
        }
    }

    private static void CheckEditorContract(ActionSemantics facts, ActionContractDisplay shown,
        List<ActionContractIssue> issues)
    {
        var parameters = facts.Parameters.ToDictionary(parameter => parameter.Name, StringComparer.Ordinal);
        foreach (var port in shown.Ports)
        {
            if (!parameters.TryGetValue(port, out var parameter))
            {
                issues.Add(new ActionContractIssue("PortNotDeclared", facts.Key, port,
                    "the display catalogue lists a port that is not a parameter"));
            }
            else if (parameter.Shape is ActionValueShape.Steps
                || (parameter.Shape is ActionValueShape.Rows && parameter.Picker != ActionPickerKind.Region))
            {
                issues.Add(new ActionContractIssue("PortShape", facts.Key, port,
                    "a steps or non-region rows parameter cannot be a port"));
            }
        }

        var results = facts.Returns.Select(result => result.Key).ToHashSet(StringComparer.Ordinal);
        foreach (var output in shown.Outputs.Where(output => !results.Contains(output)))
        {
            issues.Add(new ActionContractIssue("PortNotDeclared", facts.Key, output,
                "the display catalogue lists an output that is not a return"));
        }

        foreach (var summary in shown.Summary.Where(summary => !parameters.ContainsKey(summary)))
        {
            issues.Add(new ActionContractIssue("PortNotDeclared", facts.Key, summary,
                "the display catalogue lists a summary field that is not a parameter"));
        }
    }

    private static void CheckReturns(ActionSemantics facts, ActionContractDisplay shown,
        List<ActionContractIssue> issues)
    {
        var known = new HashSet<string>(facts.Returns.Select(result => result.Key),
            StringComparer.Ordinal);
        var shownKeys = new HashSet<string>(StringComparer.Ordinal);

        foreach (var result in shown.Returns)
        {
            if (!shownKeys.Add(result))
            {
                issues.Add(new ActionContractIssue("DuplicateReturn", facts.Key, result,
                    "the display catalogue names this result twice"));
                continue;
            }

            if (!known.Contains(result))
            {
                issues.Add(new ActionContractIssue("OrphanReturn", facts.Key, result,
                    "the display catalogue has it and the engine's catalogue does not"));
            }
        }
    }
}
