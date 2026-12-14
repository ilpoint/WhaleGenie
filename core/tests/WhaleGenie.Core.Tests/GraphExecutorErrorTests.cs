using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Core.Tests;

/// <summary>
/// The token walker's failure path: an error edge takes precedence over the node's failure rule,
/// carries the caught context to the handler, and the handler's own failure is reported like any
/// other. A graph with no error edge falls back to StepMeta.OnError.
/// </summary>
public class GraphExecutorErrorTests
{
    [Fact]
    public async Task A_failed_node_follows_its_error_edge_and_hands_the_caught_context_to_the_handler()
    {
        object? caughtKey = null;
        object? caughtDetail = null;
        object? caughtNode = null;
        object? caughtAttempts = null;
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a"), Node("b"), Node("handler")],
            Edges =
            [
                Exec("e1", "a", "b"),
                Error("err", "a", "handler"),
                Exec("e2", "handler", "b"),
            ],
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, inputs, _) =>
        {
            if (step.Id == "a")
            {
                return Task.FromResult(new GraphNodeResult
                {
                    Failed = true,
                    FailureKey = "Run.ElementNotFound",
                    FailureDetail = "确定",
                    Attempts = 3,
                });
            }

            if (step.Id == "handler")
            {
                caughtKey = inputs[GraphPorts.CaughtKey];
                caughtDetail = inputs[GraphPorts.CaughtDetail];
                caughtNode = inputs[GraphPorts.CaughtNode];
                caughtAttempts = inputs[GraphPorts.CaughtAttempts];
            }

            return Task.FromResult(new GraphNodeResult());
        });

        Assert.Equal(["a", "handler", "b"], result.ExecutedNodeIds);
        Assert.False(result.Failed);
        var failure = Assert.Single(result.Failures);
        Assert.True(failure.Handled);
        Assert.Equal("Run.ElementNotFound", failure.Key);
        Assert.Equal("确定", failure.Detail);
        Assert.Equal(3, failure.Attempts);
        Assert.Equal("Run.ElementNotFound", caughtKey);
        Assert.Equal("确定", caughtDetail);
        Assert.Equal("a", caughtNode);
        Assert.Equal(3, caughtAttempts);
    }

    [Fact]
    public async Task A_failure_without_an_error_edge_stops_by_default()
    {
        var visited = new List<string>();
        var graph = Linear("a", "b");

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
        {
            visited.Add(step.Id);
            return Task.FromResult(step.Id == "a"
                ? new GraphNodeResult { Failed = true }
                : new GraphNodeResult());
        });

        Assert.Equal(["a"], visited);
        Assert.Equal(["a"], result.ExecutedNodeIds);
        Assert.True(result.Failed);
        var failure = Assert.Single(result.Failures);
        Assert.False(failure.Handled);
    }

    [Fact]
    public async Task A_continue_rule_follows_the_normal_edge()
    {
        var graph = Linear("a", "b");
        graph = new ExecutableGraph
        {
            EntryId = graph.EntryId,
            Nodes = [Node("a", new StepMeta { OnError = StepErrorAction.Continue }), Node("b")],
            Edges = graph.Edges,
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
            Task.FromResult(step.Id == "a" ? new GraphNodeResult { Failed = true } : new GraphNodeResult()));

        Assert.Equal(["a", "b"], result.ExecutedNodeIds);
        Assert.False(result.Failed);
        Assert.True(Assert.Single(result.Failures).Handled);
    }

    [Fact]
    public async Task An_error_edge_wins_over_a_stop_rule()
    {
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a"), Node("handler")],
            Edges = [Error("err", "a", "handler")],
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
            Task.FromResult(step.Id == "a" ? new GraphNodeResult { Failed = true } : new GraphNodeResult()));

        Assert.Equal(["a", "handler"], result.ExecutedNodeIds);
        Assert.False(result.Failed);
        Assert.True(Assert.Single(result.Failures).Handled);
    }

    [Fact]
    public async Task A_failed_handler_is_reported_as_another_failure()
    {
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a"), Node("handler")],
            Edges = [Error("err", "a", "handler")],
        };

        var result = await new GraphExecutor().RunAsync(graph, (_, _, _) =>
            Task.FromResult(new GraphNodeResult { Failed = true, FailureKey = "Run.Failed" }));

        Assert.True(result.Failed);
        Assert.Equal(2, result.Failures.Count);
        Assert.True(result.Failures[0].Handled);
        Assert.False(result.Failures[1].Handled);
    }

    [Fact]
    public async Task An_error_edge_cannot_point_back_to_itself()
    {
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a")],
            Edges = [Error("err", "a", "a")],
        };

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new GraphExecutor().RunAsync(graph, (_, _, _) =>
                Task.FromResult(new GraphNodeResult { Failed = true })));
    }

    private static ExecutableGraph Linear(params string[] ids)
    {
        var graph = new ExecutableGraph
        {
            EntryId = ids[0],
            Nodes = ids.Select(id => Node(id)).ToList(),
            Edges = ids.Zip(ids.Skip(1), (from, to) => Exec("e" + from, from, to)).ToList(),
        };
        return graph;
    }

    private static ExecutableGraphNode Node(string id, StepMeta? meta = null)
        => new() { Step = new ExecutableStep { Id = id, Type = "control.sequence", Meta = meta ?? StepMeta.Empty } };

    private static ExecutableGraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            Kind = GraphPorts.Exec,
            FromNode = from,
            FromPort = GraphPorts.ExecOut,
            ToNode = to,
            ToPort = GraphPorts.ExecIn,
        };

    private static ExecutableGraphEdge Error(string id, string from, string to)
        => new()
        {
            Id = id,
            Kind = GraphPorts.Error,
            FromNode = from,
            FromPort = GraphPorts.ErrorOut,
            ToNode = to,
            ToPort = GraphPorts.ExecIn,
        };
}