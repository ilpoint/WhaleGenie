using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Models;

/// <summary>
/// What a node holds has to be a value the catalogue allows: a choice the action offers, and a
/// number inside the range the field's own limits or its unit give. A number written as an
/// expression is not asked, because what it works out to is only known when the step runs. The
/// browser's graph-validation.ts decides the same way from the same catalogue.
/// </summary>
public static class GraphValueChecks
{
    /// <summary>Adds one problem for every value the node holds that the catalogue does not allow.</summary>
    public static void Check(GraphNode node, ActionSemantics action, List<GraphProblem> problems)
    {
        foreach (var parameter in action.Parameters)
        {
            if (node.Parameters[parameter.Name] is not JsonValue value)
            {
                continue;
            }

            if (parameter.Shape == ActionValueShape.Choice
                && parameter.Options.Count > 0
                && !parameter.AllowsUnknownOption
                && value.TryGetValue<string>(out var word)
                && !parameter.Options.Contains(word, StringComparer.Ordinal))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.BadOption,
                    NodeId = node.Id,
                    Detail = parameter.Name,
                });
            }

            if (parameter.Shape == ActionValueShape.Number
                && value.TryGetValue<double>(out var number)
                && (number < (double)parameter.MinimumValue || number > (double)parameter.MaximumValue))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.BadNumber,
                    NodeId = node.Id,
                    Detail = parameter.Name,
                });
            }
        }
    }
}
