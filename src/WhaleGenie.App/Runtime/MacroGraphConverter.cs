using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>
/// Turns the file shape of a macro graph into the runnable shape the engine owns. The editor's
/// nodes and ports stay in the domain; only the step, the child lists and the edges cross over.
/// </summary>
public static class MacroGraphConverter
{
    public static ExecutableGraph ToExecutable(MacroGraph graph)
    {
        ArgumentNullException.ThrowIfNull(graph);
        return Convert(graph);
    }

    private static ExecutableGraph Convert(MacroGraph graph)
        => new()
        {
            EntryId = graph.Entry,
            Nodes = [.. graph.Nodes.Select(Convert)],
            Edges =
            [
                .. graph.Edges.Select(edge => new ExecutableGraphEdge
                {
                    Id = edge.Id,
                    Kind = edge.Kind,
                    FromNode = edge.From.Node,
                    FromPort = edge.From.Port,
                    ToNode = edge.To.Node,
                    ToPort = edge.To.Port,
                }),
            ],
        };

    private static ExecutableGraphNode Convert(GraphNode node)
    {
        var lists = new Dictionary<string, ExecutableGraph>(StringComparer.Ordinal);
        foreach (var (name, child) in node.Lists)
        {
            lists[name] = Convert(child);
        }

        return new ExecutableGraphNode { Step = ToStep(node), Lists = lists };
    }

    private static ExecutableStep ToStep(GraphNode node)
    {
        var definition = ActionCatalog.Find(node.Type);
        var step = new MacroStep
        {
            Type = node.Type,
            Id = node.Id,
            Meta = StepMeta.FromJson(node.Meta),
        };

        foreach (var (name, value) in node.Parameters)
        {
            step.Parameters.Add(StepParameter.FromJson(name, value, definition));
        }

        // The child lists travel with the step: the graph executor orders the top-level nodes, and
        // the tree runner inside one node still owns the branch it chose.
        foreach (var (name, child) in node.Lists)
        {
            step.Parameters.Add(new StepParameter
            {
                Name = name,
                Kind = ActionParameterKind.Steps,
                Steps = MacroGraphSteps.ToSteps(child),
            });
        }

        return new[] { step }.ToExecutable()[0];
    }
}
