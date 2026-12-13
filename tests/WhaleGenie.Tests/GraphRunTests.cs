using System;
using System.Linq;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

/// <summary>
/// The production graph path: the scheduler orders the nodes, the existing tree runner carries them
/// out, and the debugger's own run command reaches it whenever the macro carries a graph.
/// </summary>
public class GraphRunTests
{
    [Fact]
    public async Task The_graph_runner_orders_the_nodes_and_the_tree_runner_runs_them()
    {
        var graph = Linear("first", "second");

        var outcome = await new MacroGraphRunner().RunAsync(graph,
            new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded);
        Assert.Equal(["first", "second"], outcome.Graph.ExecutedNodeIds);
    }

    [Fact]
    public async Task A_data_edge_hands_the_upstream_result_to_the_downstream_step()
    {
        // The whole point of a data edge, carried out for real: the upstream action computes its
        // result, the graph runner patches the downstream parameter into a reference to it, and the
        // tree runner reads the variable at the moment the downstream step runs.
        var graph = new MacroGraph { Entry = "encode" };
        graph.Nodes.Add(new GraphNode
        {
            Id = "encode",
            Type = "data.base64Encode",
            Parameters = new JsonObject
            {
                ["dataText"] = "你好",
                ["returns"] = new JsonArray
                {
                    new JsonObject { [FieldNames.Key] = "encoded", [FieldNames.Name] = "b64" },
                },
            },
        });
        graph.Nodes.Add(new GraphNode
        {
            Id = "keep",
            Type = "control.setVariable",
            Parameters = new JsonObject
            {
                ["name"] = "handed",
                ["scope"] = "local",
            },
        });
        graph.Edges.Add(Exec("e1", "encode", "keep"));
        graph.Edges.Add(new GraphEdge
        {
            Id = "d1",
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = "encode", Port = "result:encoded" },
            To = new GraphPortRef { Node = "keep", Port = "param:value" },
        });

        var runner = new MacroRunner(MacroVariables.Seed());
        var outcome = await new MacroGraphRunner().RunAsync(graph, runner);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key);
        Assert.Equal(["encode", "keep"], outcome.Graph.ExecutedNodeIds);
        Assert.Equal("5L2g5aW9", runner.Variables.Local.Values["handed"].AsText());
    }

    [Fact]
    public async Task A_graph_the_validator_refuses_runs_no_device_action()
    {
        var graph = new MacroGraph { Entry = "missing" };
        graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });

        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed())));

        Assert.Contains(GraphProblemCode.EntryNotInGraph, refused.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_cycle_is_refused_before_anything_runs()
    {
        var graph = Linear("a", "b");
        graph.Edges.Add(Exec("e2", "b", "a"));

        // The entry also has an incoming edge, so that is the first word of the refusal; what matters
        // is that a cycle is among the reasons and that nothing ran.
        Assert.Contains(GraphProblemCode.Cycle,
            GraphValidator.Validate(graph).Select(problem => problem.Code));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed())));
    }

    [Fact]
    public async Task A_data_edge_inside_a_container_hands_the_result_on()
    {
        // A child list is a graph of its own: its data edges are patched against its own steps, so
        // a value computed inside a loop body reaches the step that reads it.
        var body = new MacroGraph { Entry = "encode" };
        body.Nodes.Add(Encode("encode"));
        body.Nodes.Add(Keep("keep"));
        body.Edges.Add(Exec("e1", "encode", "keep"));
        body.Edges.Add(new GraphEdge
        {
            Id = "d1",
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = "encode", Port = "result:encoded" },
            To = new GraphPortRef { Node = "keep", Port = "param:value" },
        });

        var loop = new GraphNode
        {
            Id = "loop",
            Type = "control.repeat",
            Parameters = new JsonObject { ["times"] = 1, ["intervalMs"] = 0 },
        };
        loop.Lists["body"] = body;
        var graph = new MacroGraph { Entry = "loop" };
        graph.Nodes.Add(loop);

        var runner = new MacroRunner(MacroVariables.Seed());
        var outcome = await new MacroGraphRunner().RunAsync(graph, runner);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key);
        Assert.Equal(["loop", "loop/encode", "loop/keep"], outcome.Graph.ExecutedNodeIds);
        Assert.Equal("5L2g5aW9", runner.Variables.Local.Values["handed"].AsText());
    }

    private static GraphNode Encode(string id) => new()
    {
        Id = id,
        Type = "data.base64Encode",
        Parameters = new JsonObject
        {
            ["dataText"] = "你好",
            ["returns"] = new JsonArray
            {
                new JsonObject { [FieldNames.Key] = "encoded", [FieldNames.Name] = "b64" },
            },
        },
    };

    private static GraphNode Keep(string id) => new()
    {
        Id = id,
        Type = "control.setVariable",
        Parameters = new JsonObject
        {
            ["name"] = "handed",
            ["scope"] = "local",
        },
    };

    [Fact]
    public async Task The_debuggers_run_command_takes_the_graph_path_for_a_graph_macro()
    {
        var recording = new RecordingRunner();
        var macro = new MacroItem { Name = "graphed" };
        macro.Graph.Entry = "first";
        macro.Graph.Nodes.Add(new GraphNode { Id = "first", Type = "control.sequence" });
        macro.Graph.Nodes.Add(new GraphNode
        {
            Id = "second",
            Type = "control.sequence",
            X = 100,
            Y = 0,
        });
        macro.Graph.Edges.Add(Exec("e1", "first", "second"));

        var run = new RunViewModel([], NullDeviceLayer.Instance, graphs: recording);
        await run.DebugAsync(macro);
        run.RunCommand.Execute(null);
        while (run.IsBusy)
        {
            await Task.Delay(1);
        }

        Assert.Equal(1, recording.Calls);
        Assert.Equal("first", recording.Seen?.Entry);
    }

    private sealed class RecordingRunner : MacroGraphRunner
    {
        public int Calls { get; private set; }

        public MacroGraph? Seen { get; private set; }

        public override Task<GraphRunOutcome> RunAsync(MacroGraph graph, MacroRunner runner,
            CancellationToken cancellationToken = default)
        {
            Calls++;
            Seen = graph;
            return base.RunAsync(graph, runner, cancellationToken);
        }
    }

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
