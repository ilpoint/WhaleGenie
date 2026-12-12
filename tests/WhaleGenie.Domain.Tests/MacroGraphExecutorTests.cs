using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Runtime;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// The graph run path: a macro graph is converted to the engine's executable graph and scheduled by
/// the core executor. Serial order, data edges, containers and the validator gate are checked here.
/// </summary>
public class MacroGraphExecutorTests
{
    [Fact]
    public async Task Execution_follows_the_execution_edges()
    {
        var visited = new List<string>();
        var graph = Linear("a", "b", "c");

        var result = await Run(graph, (step, _, _) =>
        {
            visited.Add(step.Id);
            return Task.FromResult(new GraphNodeResult());
        });

        Assert.Equal(["a", "b", "c"], result.ExecutedNodeIds);
        Assert.Equal(["a", "b", "c"], visited);
    }

    [Fact]
    public async Task A_data_edge_hands_a_value_to_the_next_node()
    {
        object? received = null;
        var graph = new MacroGraph { Entry = "repeat" };
        graph.Nodes.Add(new GraphNode
        {
            Id = "repeat",
            Type = "control.repeat",
            Parameters = new JsonObject
            {
                ["times"] = 2,
                ["intervalMs"] = 10,
                // The validator only lets a data edge read a result the upstream has named.
                ["returns"] = new JsonArray
                {
                    new JsonObject { [FieldNames.Key] = "ended", [FieldNames.Name] = "ended" },
                },
            },
        });
        graph.Nodes.Add(new GraphNode { Id = "note", Type = "control.note" });
        graph.Edges.Add(Exec("e1", "repeat", "note"));
        graph.Edges.Add(new GraphEdge
        {
            Id = "e2",
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = "repeat", Port = "result:ended" },
            To = new GraphPortRef { Node = "note", Port = "param:note" },
        });

        await Run(graph, (step, inputs, _) =>
        {
            if (step.Id == "repeat")
            {
                return Task.FromResult(new GraphNodeResult
                {
                    Outputs = new Dictionary<string, object?> { ["ended"] = 42 },
                });
            }

            received = inputs["note"];
            return Task.FromResult(new GraphNodeResult());
        });

        Assert.Equal(42, received);
    }

    [Fact]
    public async Task A_container_runs_the_branch_it_chose()
    {
        var visited = new List<string>();
        var body = new MacroGraph { Entry = "b" };
        body.Nodes.Add(new GraphNode { Id = "b", Type = "control.sequence" });

        var graph = new MacroGraph { Entry = "if1" };
        var container = new GraphNode
        {
            Id = "if1",
            Type = "control.if",
            Parameters = new JsonObject { ["condition"] = "true" },
        };
        container.Lists["then"] = body;
        graph.Nodes.Add(container);

        var result = await Run(graph, (step, _, _) =>
        {
            visited.Add(step.Id);
            return Task.FromResult(step.Id == "if1"
                ? new GraphNodeResult { Branch = "then" }
                : new GraphNodeResult());
        });

        Assert.Equal(["if1", "if1/b"], result.ExecutedNodeIds);
        Assert.Equal(["if1", "b"], visited);
    }

    [Fact]
    public async Task A_graph_the_validator_rejects_does_not_run()
    {
        var ran = false;
        var graph = new MacroGraph { Entry = "ghost" };
        graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Run(graph, (_, _, _) =>
            {
                ran = true;
                return Task.FromResult(new GraphNodeResult());
            }));

        Assert.False(ran);
    }

    [Fact]
    public async Task A_cycle_does_not_run()
    {
        var graph = Linear("a", "b");
        graph.Edges.Add(Exec("e2", "b", "a"));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Run(graph, (_, _, _) => Task.FromResult(new GraphNodeResult())));
    }

    private static Task<GraphRunResult> Run(MacroGraph graph, GraphNodeRunner runner)
        => new MacroGraphExecutor().RunAsync(graph, runner);

    private static MacroGraph Linear(params string[] ids)
    {
        var graph = new MacroGraph { Entry = ids[0] };
        foreach (var id in ids)
        {
            graph.Nodes.Add(new GraphNode { Id = id, Type = "control.sequence" });
        }

        for (var index = 1; index < ids.Length; index++)
        {
            graph.Edges.Add(Exec("e" + index, ids[index - 1], ids[index]));
        }

        return graph;
    }

    private static GraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            From = new GraphPortRef { Node = from, Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
        };
}
