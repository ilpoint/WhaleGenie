using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace WhaleGenie.Core.Execution;

/// <summary>
/// Runs a graph serially: execution edges decide the order, data edges only carry values. A
/// container node hands back the branch it chose and how many times to run it, so the executor
/// stays independent of any one action family.
/// </summary>
public sealed class GraphExecutor
{
    public async Task<GraphRunResult> RunAsync(
        ExecutableGraph graph,
        GraphNodeRunner runner,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(graph);
        ArgumentNullException.ThrowIfNull(runner);

        var nodes = new Dictionary<string, ExecutableGraphNode>(StringComparer.Ordinal);
        foreach (var node in graph.Nodes)
        {
            if (!nodes.TryAdd(node.Step.Id, node))
            {
                throw new InvalidOperationException($"duplicate node id: {node.Step.Id}");
            }
        }

        if (string.IsNullOrWhiteSpace(graph.EntryId))
        {
            throw new InvalidOperationException("graph has no entry");
        }

        if (!nodes.ContainsKey(graph.EntryId))
        {
            throw new InvalidOperationException($"entry node is missing: {graph.EntryId}");
        }

        var order = Order(graph, nodes);
        var outputs = new Dictionary<(string Node, string Port), object?>();
        var executed = new List<string>();

        foreach (var id in order)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var node = nodes[id];
            var inputs = Inputs(id, graph, outputs);
            var result = await runner(node.Step, inputs, cancellationToken);
            foreach (var (key, value) in result.Outputs)
            {
                outputs[(id, GraphPorts.ResultPrefix + key)] = value;
            }

            executed.Add(id);

            if (!string.IsNullOrEmpty(result.Branch) && node.Lists.TryGetValue(result.Branch, out var child))
            {
                for (var repeat = 0; repeat < result.Repeat; repeat++)
                {
                    var childRun = await RunAsync(child, runner, cancellationToken);
                    executed.AddRange(childRun.ExecutedNodeIds.Select(childId => id + "/" + childId));
                }
            }
        }

        return new GraphRunResult { ExecutedNodeIds = executed };
    }

    private static IReadOnlyDictionary<string, object?> Inputs(
        string nodeId,
        ExecutableGraph graph,
        Dictionary<(string Node, string Port), object?> outputs)
    {
        var inputs = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var edge in graph.Edges)
        {
            if (edge.Kind != GraphPorts.Data || edge.ToNode != nodeId)
            {
                continue;
            }

            var name = edge.ToPort.StartsWith(GraphPorts.ParamPrefix, StringComparison.Ordinal)
                ? edge.ToPort[GraphPorts.ParamPrefix.Length..]
                : edge.ToPort;
            outputs.TryGetValue((edge.FromNode, edge.FromPort), out var value);
            inputs[name] = value;
        }

        return inputs;
    }

    private static List<string> Order(
        ExecutableGraph graph,
        Dictionary<string, ExecutableGraphNode> nodes)
    {
        var ids = graph.Nodes.Select(node => node.Step.Id).ToList();
        var position = ids.Select((id, index) => (id, index))
            .ToDictionary(pair => pair.id, pair => pair.index, StringComparer.Ordinal);
        var incoming = ids.ToDictionary(id => id, _ => new HashSet<string>(StringComparer.Ordinal), StringComparer.Ordinal);
        var outgoing = ids.ToDictionary(id => id, _ => new List<string>(), StringComparer.Ordinal);

        foreach (var edge in graph.Edges)
        {
            if (!nodes.ContainsKey(edge.FromNode) || !nodes.ContainsKey(edge.ToNode))
            {
                continue;
            }

            if (incoming[edge.ToNode].Add(edge.FromNode))
            {
                outgoing[edge.FromNode].Add(edge.ToNode);
            }
        }

        var ready = ids.Where(id => incoming[id].Count == 0)
            .OrderBy(id => position[id])
            .ToList();
        var order = new List<string>();

        while (ready.Count > 0)
        {
            var id = ready[0];
            ready.RemoveAt(0);
            order.Add(id);
            foreach (var next in outgoing[id])
            {
                if (incoming[next].Remove(id) && incoming[next].Count == 0)
                {
                    ready.Add(next);
                    ready.Sort((left, right) => position[left].CompareTo(position[right]));
                }
            }
        }

        if (order.Count != ids.Count)
        {
            throw new InvalidOperationException("graph has a cycle");
        }

        return order;
    }
}
