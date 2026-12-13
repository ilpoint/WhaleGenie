using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Models;

/// <summary>
/// Turns a saved macro graph back into the step tree the existing runner walks. The graph is the
/// document a package carries; the tree is still what the run engine executes, so this is the one
/// place the two shapes meet when a package written with <c>graph</c> is opened.
/// </summary>
public static class MacroGraphSteps
{
    /// <summary>The graph as the steps a run understands, in execution order.</summary>
    public static List<MacroStep> ToSteps(MacroGraph graph)
    {
        ArgumentNullException.ThrowIfNull(graph);

        var byId = new Dictionary<string, GraphNode>(StringComparer.Ordinal);
        foreach (var node in graph.Nodes)
        {
            byId.TryAdd(node.Id, node);
        }

        return [.. Order(graph, byId).Select(node => ToStep(node))];
    }

    /// <summary>Turns one graph node into the step shape the editor form edits.</summary>
    public static MacroStep ToStep(GraphNode node)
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

        foreach (var (name, child) in node.Lists)
        {
            step.Parameters.Add(new StepParameter
            {
                Name = name,
                Kind = ActionParameterKind.Steps,
                Steps = ToSteps(child),
            });
        }

        return step;
    }

    /// <summary>
    /// The nodes in the order execution edges put them. A graph a validator refuses still yields a
    /// list: the file is read first and the refusal is worded by the package, so this cannot be the
    /// place a cycle becomes a raw exception.
    /// </summary>
    private static List<GraphNode> Order(MacroGraph graph, Dictionary<string, GraphNode> byId)
    {
        var nodes = graph.Nodes.Where(node => byId.TryGetValue(node.Id, out var kept)
            && ReferenceEquals(kept, node)).ToList();
        var position = nodes.Select((node, index) => (node.Id, index))
            .ToDictionary(pair => pair.Id, pair => pair.index, StringComparer.Ordinal);
        var incoming = nodes.ToDictionary(node => node.Id, _ => 0, StringComparer.Ordinal);
        var outgoing = nodes.ToDictionary(node => node.Id, _ => new List<string>(),
            StringComparer.Ordinal);

        // Only normal execution edges order a tree projection. Data edges do not order the run,
        // and an error edge is an alternative path the tree runner does not own.
        foreach (var edge in graph.Edges.Where(edge => edge.Kind == GraphFields.Exec))
        {
            if (!byId.ContainsKey(edge.From.Node) || !byId.ContainsKey(edge.To.Node)
                || string.Equals(edge.From.Node, edge.To.Node, StringComparison.Ordinal))
            {
                continue;
            }

            if (outgoing[edge.From.Node].Contains(edge.To.Node, StringComparer.Ordinal))
            {
                continue;
            }

            outgoing[edge.From.Node].Add(edge.To.Node);
            incoming[edge.To.Node]++;
        }

        var ready = nodes.Where(node => incoming[node.Id] == 0)
            .OrderBy(node => position[node.Id])
            .ToList();
        var ordered = new List<GraphNode>();

        while (ready.Count > 0)
        {
            var node = ready[0];
            ready.RemoveAt(0);
            ordered.Add(node);
            foreach (var next in outgoing[node.Id])
            {
                incoming[next]--;
                if (incoming[next] == 0)
                {
                    ready.Add(byId[next]);
                    ready.Sort((left, right) => position[left.Id].CompareTo(position[right.Id]));
                }
            }
        }

        if (ordered.Count != nodes.Count)
        {
            return nodes;
        }

        return ordered;
    }
}
