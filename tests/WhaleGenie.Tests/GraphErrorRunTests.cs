using System.Linq;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

/// <summary>
/// The production graph path with a failing step: an error edge is taken after the step's own
/// retries, the normal successor is skipped, and an error edge with nowhere to go still stops the
/// run with the engine's failure key.
/// </summary>
public class GraphErrorRunTests
{
    [Fact]
    public async Task A_failed_node_takes_the_error_edge_and_the_handler_runs()
    {
        var graph = new MacroGraph { Entry = "fail" };
        graph.Nodes.Add(Fail("fail", "boom"));
        graph.Nodes.Add(Note("handler", "handled"));
        graph.Nodes.Add(Note("after", "after"));
        graph.Edges.Add(Exec("e1", "fail", "after"));
        graph.Edges.Add(Error("err", "fail", "handler"));

        var outcome = await new MacroGraphRunner().RunAsync(graph,
            new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(["fail", "handler"], outcome.Graph.ExecutedNodeIds);
        var failure = Assert.Single(outcome.Graph.Failures);
        Assert.True(failure.Handled);
        Assert.Equal(RunKeys.StepFailedByMacro, failure.Key);
    }

    [Fact]
    public async Task The_handler_reads_the_caught_failure_as_a_variable()
    {
        var graph = new MacroGraph { Entry = "fail" };
        graph.Nodes.Add(Fail("fail", "boom"));
        graph.Nodes.Add(SetVariable("handler", "seen", "caught.key"));
        graph.Edges.Add(Error("err", "fail", "handler"));

        var runner = new MacroRunner(MacroVariables.Seed());
        var outcome = await new MacroGraphRunner().RunAsync(graph, runner);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(RunKeys.StepFailedByMacro, runner.Variables.Local.Values["seen"].AsText());
    }

    [Fact]
    public async Task A_failed_node_with_no_error_edge_stops_the_run()
    {
        var graph = new MacroGraph { Entry = "fail" };
        graph.Nodes.Add(Fail("fail", "boom"));

        var outcome = await new MacroGraphRunner().RunAsync(graph,
            new MacroRunner(MacroVariables.Seed()));

        Assert.False(outcome.Run.Succeeded);
        Assert.Equal(RunKeys.StepFailedByMacro, outcome.Run.Key);
        Assert.Equal(["fail"], outcome.Graph.ExecutedNodeIds);
        Assert.True(outcome.Graph.Failed);
    }

    private static GraphNode Fail(string id, string reason) => new()
    {
        Id = id,
        Type = "control.fail",
        Parameters = new JsonObject { ["reason"] = reason },
    };

    private static GraphNode Note(string id, string note) => new()
    {
        Id = id,
        Type = "control.note",
        Parameters = new JsonObject { ["note"] = note },
    };

    private static GraphNode SetVariable(string id, string name, string value) => new()
    {
        Id = id,
        Type = "control.setVariable",
        Parameters = new JsonObject
        {
            ["name"] = name,
            ["scope"] = "local",
            ["value"] = new JsonObject { ["name"] = value },
        },
    };

    private static GraphEdge Exec(string id, string from, string to) => new()
    {
        Id = id,
        Kind = GraphFields.Exec,
        From = new GraphPortRef { Node = from, Port = GraphFields.ExecOut },
        To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
    };

    private static GraphEdge Error(string id, string from, string to) => new()
    {
        Id = id,
        Kind = GraphFields.Error,
        From = new GraphPortRef { Node = from, Port = GraphFields.ErrorOut },
        To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
    };
}