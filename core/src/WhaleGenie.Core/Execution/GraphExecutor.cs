using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace WhaleGenie.Core.Execution;

/// <summary>
/// Runs a graph as a single token: each node decides whether the token leaves through its normal
/// execution edge or, when it fails, through its error edge. The runner still carries out the
/// action; this type owns only the walk, the data values and the failure record.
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

        var nodes = Index(graph);
        if (string.IsNullOrWhiteSpace(graph.EntryId))
        {
            throw new InvalidOperationException("graph has no entry");
        }

        if (!nodes.ContainsKey(graph.EntryId))
        {
            throw new InvalidOperationException($"entry node is missing: {graph.EntryId}");
        }

        return await WalkAsync(graph, nodes, runner, prefix: string.Empty, repeatIndex: null, cancellationToken)
            .ConfigureAwait(false);
    }

    /// <summary>
    /// Walks one graph from its entry. A child list is walked by the same method, with the
    /// container's node id as the prefix; its own outputs stay inside that child.
    /// </summary>
    private static async Task<GraphRunResult> WalkAsync(
        ExecutableGraph graph,
        IReadOnlyDictionary<string, ExecutableGraphNode> nodes,
        GraphNodeRunner runner,
        string prefix,
        int? repeatIndex,
        CancellationToken cancellationToken)
    {
        var executed = new List<string>();
        var failures = new List<GraphNodeFailure>();
        var outputs = new Dictionary<(string Node, string Port), object?>();
        var visited = new HashSet<string>(StringComparer.Ordinal);
        ErrorContext? errorContext = null;
        string? errorTarget = null;
        string? current = graph.EntryId;

        while (current is not null)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (!visited.Add(current))
            {
                throw new InvalidOperationException($"graph has a cycle at {current}");
            }

            if (!nodes.TryGetValue(current, out var node))
            {
                throw new InvalidOperationException($"edge target is missing: {current}");
            }

            // An error handler may itself sit on a normal incoming edge; the join that follows it
            // is where the error context stops travelling.
            if (errorContext is not null
                && !string.Equals(current, errorTarget, StringComparison.Ordinal)
                && HasNormalIncoming(graph, current))
            {
                errorContext = null;
            }

            var inputs = Inputs(graph, current, outputs, errorContext, repeatIndex);
            var result = await runner(node.Step, inputs, cancellationToken).ConfigureAwait(false);

            foreach (var (key, value) in result.Outputs)
            {
                outputs[(current, GraphPorts.ResultPrefix + key)] = value;
            }

            executed.Add(prefix + current);
            executed.AddRange(result.ExecutedNodeIds);

            if (result.Stopped)
            {
                return new GraphRunResult
                {
                    ExecutedNodeIds = executed,
                    Failures = failures,
                    Stopped = true,
                };
            }

            if (result.Failed)
            {
                var failure = new GraphNodeFailure(
                    prefix + current,
                    FailureKey(result),
                    result.FailureDetail,
                    Attempts(result),
                    Handled: false);
                var errorEdge = Outgoing(graph, current, GraphPorts.Error);
                if (errorEdge is not null)
                {
                    failures.Add(failure with { Handled = true });
                    errorContext = new ErrorContext(
                        failure.Key,
                        failure.Detail,
                        failure.NodeId,
                        failure.Attempts);
                    errorTarget = errorEdge.ToNode;
                    current = errorEdge.ToNode;
                    continue;
                }

                // No error edge: the node's own rule decides. An ask has nobody to ask in the
                // engine, so it ends the run the way SilentRunHost does.
                if (node.Step.Meta.OnError is StepErrorAction.Continue or StepErrorAction.NextIteration)
                {
                    failures.Add(failure with { Handled = true });
                    current = Next(graph, current);
                    continue;
                }

                failures.Add(failure);
                return new GraphRunResult { ExecutedNodeIds = executed, Failures = failures };
            }

            if (!string.IsNullOrEmpty(result.Branch) && Child(node, result.Branch) is { } child)
            {
                for (var repeat = 0; repeat < result.Repeat; repeat++)
                {
                    var childResult = await WalkAsync(
                        child,
                        Index(child),
                        runner,
                        prefix + current + "/",
                        repeat,
                        cancellationToken).ConfigureAwait(false);

                    executed.AddRange(childResult.ExecutedNodeIds);
                    failures.AddRange(childResult.Failures);
                    if (childResult.Failed || childResult.Stopped)
                    {
                        return new GraphRunResult
                        {
                            ExecutedNodeIds = executed,
                            Failures = failures,
                            Stopped = childResult.Stopped,
                        };
                    }
                }
            }

            current = Next(graph, current);
        }

        return new GraphRunResult { ExecutedNodeIds = executed, Failures = failures };
    }

    /// <summary>The node table, with the duplicate-id guard the old scheduler had.</summary>
    private static Dictionary<string, ExecutableGraphNode> Index(ExecutableGraph graph)
    {
        var nodes = new Dictionary<string, ExecutableGraphNode>(StringComparer.Ordinal);
        foreach (var node in graph.Nodes)
        {
            if (!nodes.TryAdd(node.Step.Id, node))
            {
                throw new InvalidOperationException($"duplicate node id: {node.Step.Id}");
            }
        }

        return nodes;
    }

    /// <summary>What a node receives from its data edges, plus the error context on an error path.</summary>
    private static Dictionary<string, object?> Inputs(
        ExecutableGraph graph,
        string nodeId,
        IReadOnlyDictionary<(string Node, string Port), object?> outputs,
        ErrorContext? errorContext,
        int? repeatIndex)
    {
        var inputs = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var edge in graph.Edges)
        {
            if (!string.Equals(edge.Kind, GraphPorts.Data, StringComparison.Ordinal)
                || !string.Equals(edge.ToNode, nodeId, StringComparison.Ordinal))
            {
                continue;
            }

            var name = edge.ToPort.StartsWith(GraphPorts.ParamPrefix, StringComparison.Ordinal)
                ? edge.ToPort[GraphPorts.ParamPrefix.Length..]
                : edge.ToPort;
            outputs.TryGetValue((edge.FromNode, edge.FromPort), out var value);
            inputs[name] = value;
        }

        if (repeatIndex is { } index)
        {
            inputs[GraphPorts.RepeatIndex] = index;
        }

        if (errorContext is not null)
        {
            inputs[GraphPorts.CaughtKey] = errorContext.Key;
            inputs[GraphPorts.CaughtDetail] = errorContext.Detail;
            inputs[GraphPorts.CaughtNode] = errorContext.Node;
            inputs[GraphPorts.CaughtAttempts] = errorContext.Attempts;
        }

        return inputs;
    }

    /// <summary>Resolves a one-level list name or a nested <c>list/node/list</c> branch path.</summary>
    private static ExecutableGraph? Child(ExecutableGraphNode node, string branch)
    {
        var separator = branch.IndexOf('/');
        if (separator < 0)
        {
            return node.Lists.TryGetValue(branch, out var direct) ? direct : null;
        }

        if (!node.Lists.TryGetValue(branch[..separator], out var container))
        {
            return null;
        }

        var rest = branch[(separator + 1)..].Split('/');
        if (rest.Length != 2
            || container.Nodes.FirstOrDefault(candidate => candidate.Step.Id == rest[0]) is not { } childNode)
        {
            return null;
        }

        return childNode.Lists.TryGetValue(rest[1], out var child) ? child : null;
    }

    /// <summary>The one outgoing edge of a kind, or null when the token stops here.</summary>
    private static ExecutableGraphEdge? Outgoing(ExecutableGraph graph, string nodeId, string kind)
    {
        var edges = graph.Edges.Where(edge =>
            string.Equals(edge.Kind, kind, StringComparison.Ordinal)
            && string.Equals(edge.FromNode, nodeId, StringComparison.Ordinal)).ToList();
        if (edges.Count > 1)
        {
            throw new InvalidOperationException($"node {nodeId} has more than one {kind} edge");
        }

        return edges.Count == 0 ? null : edges[0];
    }

    private static string? Next(ExecutableGraph graph, string nodeId)
        => Outgoing(graph, nodeId, GraphPorts.Exec)?.ToNode;

    private static bool HasNormalIncoming(ExecutableGraph graph, string nodeId)
        => graph.Edges.Any(edge =>
            string.Equals(edge.Kind, GraphPorts.Exec, StringComparison.Ordinal)
            && string.Equals(edge.ToNode, nodeId, StringComparison.Ordinal));

    private static string FailureKey(GraphNodeResult result)
        => string.IsNullOrEmpty(result.FailureKey) ? RunKeys.Failed : result.FailureKey;

    private static int Attempts(GraphNodeResult result) => Math.Max(1, result.Attempts);

    /// <summary>What an error edge hands the handler; it lives for the error branch only.</summary>
    private sealed record ErrorContext(string Key, string Detail, string Node, int Attempts);
}
