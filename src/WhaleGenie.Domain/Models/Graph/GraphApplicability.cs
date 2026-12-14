using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;

namespace WhaleGenie.Models;

/// <summary>
/// Whether a parameter is asked for, given what the node says. A conditional parameter is asked
/// for only while the settings it follows say so — the rule the engine's StepChecks applies before
/// a step runs, and the rule the action form draws by. The browser's graph-applicability.ts decides
/// the same way from the same catalogue.
/// </summary>
public static class GraphApplicability
{
    /// <summary>Whether the parameter has to be there for a node that says what it says.</summary>
    public static bool Applies(ActionParameterSemantics parameter, GraphNode node)
    {
        if (!parameter.Conditional || parameter.AppliesWhen.Length == 0)
        {
            return true;
        }

        return Answers(parameter.AppliesWhenValues, Answer(node, parameter.AppliesWhen))
            && (parameter.AppliesWhenAlso.Length == 0
                || Answers(parameter.AppliesWhenAlsoValues, Answer(node, parameter.AppliesWhenAlso)));
    }

    /// <summary>
    /// Whether an answer is one the parameter applies to: any when none is named, a named one, or
    /// anything at all when the names say so.
    /// </summary>
    private static bool Answers(IReadOnlyList<string> values, string said)
    {
        var answer = said.Trim();
        return values.Count == 0
            || values.Contains(answer, StringComparer.OrdinalIgnoreCase)
            || (answer.Length > 0 && values.Contains(ActionParameterSemantics.AnyValue, StringComparer.Ordinal));
    }

    /// <summary>The answer a controlling field holds, as the step reads it.</summary>
    private static string Answer(GraphNode node, string name)
        => Formula.Word(FormulaJson.Read(node.Parameters[name]));
}
