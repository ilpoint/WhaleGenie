using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Core.Tests;

/// <summary>
/// The graph scheduler: execution edges decide order, data edges carry values, container nodes
/// choose a branch and how many times it runs. Cycle and missing-entry guards are checked too.
/// </summary>
public class GraphExecutorTests
{
    [Fact]
    public async Task Execution_follows_execution_edges()
    {
        var visited = new List<string>();
        var graph = Linear("a", "b", "c");

        var result = await Run(graph, visited);

        Assert.Equal(["a", "b", "c"], result.ExecutedNodeIds);
        Assert.Equal(["a", "b", "c"], visited);
    }

    [Fact]
    public async Task A_data_edge_hands_a_value_to_the_next_node()
    {
        object? received = null;
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a"), Node("b")],
            Edges =
            [
                Exec("e1", "a", "b"),
                new ExecutableGraphEdge
                {
                    Id = "e2",
                    Kind = GraphPorts.Data,
                    FromNode = "a",
                    FromPort = "result:value",
                    ToNode = "b",
                    ToPort = "param:ms",
                },
            ],
        };

        await new GraphExecutor().RunAsync(graph, (step, inputs, _) =>
        {
            if (step.Id == "a")
            {
                return Task.FromResult(new GraphNodeResult
                {
                    Outputs = new Dictionary<string, object?> { ["value"] = 42 },
                });
            }

            received = inputs["ms"];
            return Task.FromResult(new GraphNodeResult());
        });

        Assert.Equal(42, received);
    }

    [Fact]
    public async Task A_container_runs_the_branch_it_chose()
    {
        var visited = new List<string>();
        var body = new ExecutableGraph { EntryId = "b", Nodes = [Node("b")] };
        var graph = new ExecutableGraph
        {
            EntryId = "if1",
            Nodes = [Container("if1", "then", body)],
            Edges = [],
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
        {
            visited.Add(step.Id);
            return Task.FromResult(step.Id == "if1"
                ? new GraphNodeResult { Branch = "then", Repeat = 1 }
                : new GraphNodeResult());
        });

        Assert.Equal(["if1", "if1/b"], result.ExecutedNodeIds);
        Assert.Equal(["if1", "b"], visited);
    }

    [Fact]
    public async Task A_container_repeats_its_branch()
    {
        var visited = new List<string>();
        var body = new ExecutableGraph { EntryId = "b", Nodes = [Node("b")] };
        var graph = new ExecutableGraph
        {
            EntryId = "loop1",
            Nodes = [Container("loop1", "body", body)],
            Edges = [],
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
        {
            visited.Add(step.Id);
            return Task.FromResult(step.Id == "loop1"
                ? new GraphNodeResult { Branch = "body", Repeat = 3 }
                : new GraphNodeResult());
        });

        Assert.Equal(["loop1", "loop1/b", "loop1/b", "loop1/b"], result.ExecutedNodeIds);
        Assert.Equal(3, visited.Count(id => id == "b"));
    }

    [Fact]
    public async Task A_missing_entry_is_rejected()
    {
        var graph = new ExecutableGraph { EntryId = "ghost", Nodes = [Node("a")] };

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new GraphExecutor().RunAsync(graph, (_, _, _) => Task.FromResult(new GraphNodeResult())));
    }

    [Fact]
    public async Task A_cycle_is_rejected()
    {
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a"), Node("b")],
            Edges = [Exec("e1", "a", "b"), Exec("e2", "b", "a")],
        };

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new GraphExecutor().RunAsync(graph, (_, _, _) => Task.FromResult(new GraphNodeResult())));
    }

    [Fact]
    public async Task A_stopped_child_stops_the_parent_walk()
    {
        var body = new ExecutableGraph { EntryId = "b", Nodes = [Node("b")] };
        var graph = new ExecutableGraph
        {
            EntryId = "if1",
            Nodes = [Container("if1", "then", body), Node("after")],
            Edges = [Exec("e1", "if1", "after")],
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
            Task.FromResult(step.Id == "if1"
                ? new GraphNodeResult { Branch = "then" }
                : step.Id == "b" ? new GraphNodeResult { Stopped = true } : new GraphNodeResult()));

        Assert.True(result.Stopped);
        Assert.DoesNotContain("after", result.ExecutedNodeIds);
    }

    [Fact]
    public async Task Child_graphs_are_isolated_from_the_parent_outputs()
    {
        var child = new ExecutableGraph
        {
            EntryId = "b",
            Nodes =
            [
                Node("b"),
                new ExecutableGraphNode
                {
                    Step = new ExecutableStep { Id = "c", Type = "control.sequence" },
                },
            ],
            Edges = [Exec("e1", "b", "c")],
        };
        var graph = new ExecutableGraph
        {
            EntryId = "a",
            Nodes = [Node("a"), Container("if1", "then", child)],
            Edges = [Exec("e2", "a", "if1")],
        };

        var result = await new GraphExecutor().RunAsync(graph, (step, _, _) =>
            Task.FromResult(step.Id == "if1"
                ? new GraphNodeResult { Branch = "then" }
                : new GraphNodeResult()));

        Assert.Equal(["a", "if1", "if1/b", "if1/c"], result.ExecutedNodeIds);
    }

    private static Task<GraphRunResult> Run(ExecutableGraph graph, List<string> visited)
        => new GraphExecutor().RunAsync(graph, (step, _, _) =>
        {
            visited.Add(step.Id);
            return Task.FromResult(new GraphNodeResult());
        });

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

    private static ExecutableGraphNode Node(string id)
        => new() { Step = new ExecutableStep { Id = id, Type = "control.sequence" } };

    private static ExecutableGraphNode Container(string id, string branch, ExecutableGraph child)
        => new()
        {
            Step = new ExecutableStep { Id = id, Type = "control.if" },
            Lists = new Dictionary<string, ExecutableGraph> { [branch] = child },
        };

    private static ExecutableGraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            FromNode = from,
            FromPort = GraphPorts.ExecOut,
            ToNode = to,
            ToPort = GraphPorts.ExecIn,
        };
}
