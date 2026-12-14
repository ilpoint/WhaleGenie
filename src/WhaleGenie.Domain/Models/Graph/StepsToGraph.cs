using System;
using System.Collections.Generic;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Models;

/// <summary>
/// The graph a step tree is equivalent to: one node per step, an execution edge from each step to
/// the one after it, and a child graph for every child list. A body that was produced as a tree —
/// a recording, an import, a draft — becomes the one shape a macro is written with through here.
/// </summary>
public static class StepsToGraph
{
    private const string ExecIn = "exec-in";
    private const string ExecOut = "exec-out";
    private const double StartX = 80;
    private const double StartY = 80;
    private const double GapX = 220;

    /// <summary>The graph the steps are, in the order they are listed.</summary>
    public static MacroGraph FromSteps(IReadOnlyList<MacroStep> steps)
    {
        ArgumentNullException.ThrowIfNull(steps);

        var graph = new MacroGraph();
        var ids = new HashSet<string>(StringComparer.Ordinal);
        for (var index = 0; index < steps.Count; index++)
        {
            var node = ToNode(steps[index], index, ids);
            if (index == 0)
            {
                graph.Entry = node.Id;
            }
            else
            {
                graph.Edges.Add(new GraphEdge
                {
                    Id = NextId("e", ids),
                    Kind = GraphFields.Exec,
                    From = new GraphPortRef { Node = graph.Nodes[index - 1].Id, Port = ExecOut },
                    To = new GraphPortRef { Node = node.Id, Port = ExecIn },
                });
            }

            graph.Nodes.Add(node);
        }

        return graph;
    }

    private static GraphNode ToNode(MacroStep step, int index, HashSet<string> ids)
    {
        var id = step.Id?.Trim() ?? string.Empty;
        if (id.Length == 0 || !ids.Add(id))
        {
            id = NextId("n", ids);
        }

        var node = new GraphNode
        {
            Id = id,
            Type = step.Type,
            X = StartX + (index * GapX),
            Y = StartY,
            Meta = step.Meta.ToJson(),
        };

        foreach (var parameter in step.Parameters)
        {
            if (parameter.Kind == ActionParameterKind.Steps)
            {
                node.Lists[parameter.Name] = FromSteps(parameter.Steps);
            }
            else
            {
                node.Parameters[parameter.Name] = parameter.ToJson();
            }
        }

        return node;
    }

    /// <summary>The first free name of a kind; nodes and edges share one namespace on the canvas.</summary>
    private static string NextId(string prefix, HashSet<string> ids)
    {
        var index = ids.Count + 1;
        while (!ids.Add(prefix + index))
        {
            index++;
        }

        return prefix + index;
    }
}
