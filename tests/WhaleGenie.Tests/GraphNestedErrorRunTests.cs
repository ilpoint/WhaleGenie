using System.Linq;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

/// <summary>A failure inside a child list takes that list's own error edge.</summary>
public class GraphNestedErrorRunTests
{
    [Fact]
    public async Task A_failure_inside_a_repeat_body_takes_its_error_edge()
    {
        var child = new MacroGraph { Entry = "fail" };
        child.Nodes.Add(new GraphNode { Id = "fail", Type = "control.fail", Parameters = new JsonObject { ["reason"] = "boom" } });
        child.Nodes.Add(new GraphNode { Id = "handler", Type = "control.note", Parameters = new JsonObject { ["note"] = "handled" } });
        child.Edges.Add(new GraphEdge { Id = "ce", Kind = GraphFields.Exec, From = new GraphPortRef { Node = "fail", Port = GraphFields.ExecOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });
        child.Edges.Add(new GraphEdge { Id = "cerr", Kind = GraphFields.Error, From = new GraphPortRef { Node = "fail", Port = GraphFields.ErrorOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });

        var graph = new MacroGraph { Entry = "loop" };
        var loop = new GraphNode { Id = "loop", Type = "control.repeat", Parameters = new JsonObject { ["times"] = 1, ["intervalMs"] = 0 } };
        loop.Lists["body"] = child;
        graph.Nodes.Add(loop);

        var outcome = await new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(["loop", "loop/fail", "loop/handler"], outcome.Graph.ExecutedNodeIds);
    }

    [Fact]
    public async Task A_repeated_child_reads_its_round_index()
    {
        var body = new MacroGraph { Entry = "set" };
        body.Nodes.Add(new GraphNode
        {
            Id = "set",
            Type = "control.setVariable",
            Parameters = new JsonObject
            {
                ["name"] = "seen",
                ["scope"] = "local",
                ["value"] = new JsonObject { ["name"] = "sys.loopIndex" },
            },
        });

        var graph = new MacroGraph { Entry = "loop" };
        var loop = new GraphNode { Id = "loop", Type = "control.repeat", Parameters = new JsonObject { ["times"] = 2, ["intervalMs"] = 0 } };
        loop.Lists["body"] = body;
        graph.Nodes.Add(loop);

        var runner = new MacroRunner(MacroVariables.Seed());
        var outcome = await new MacroGraphRunner().RunAsync(graph, runner);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal("1", runner.Variables.Local.Values["seen"].AsText());
    }

    [Fact]
    public async Task A_failure_inside_a_while_body_takes_its_error_edge()
    {
        var child = new MacroGraph { Entry = "fail" };
        child.Nodes.Add(new GraphNode { Id = "fail", Type = "control.fail", Parameters = new JsonObject { ["reason"] = "boom" } });
        child.Nodes.Add(new GraphNode { Id = "handler", Type = "control.note", Parameters = new JsonObject { ["note"] = "handled" } });
        child.Edges.Add(new GraphEdge { Id = "ce", Kind = GraphFields.Exec, From = new GraphPortRef { Node = "fail", Port = GraphFields.ExecOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });
        child.Edges.Add(new GraphEdge { Id = "cerr", Kind = GraphFields.Error, From = new GraphPortRef { Node = "fail", Port = GraphFields.ErrorOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });

        var graph = new MacroGraph { Entry = "while" };
        var loop = new GraphNode { Id = "while", Type = "control.while", Parameters = new JsonObject { ["condition"] = "true", ["maxIterations"] = 1, ["intervalMs"] = 0 } };
        loop.Lists["body"] = child;
        graph.Nodes.Add(loop);

        var outcome = await new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(["while", "while/fail", "while/handler"], outcome.Graph.ExecutedNodeIds);
    }

    [Fact]
    public async Task A_failure_inside_a_switch_case_takes_its_error_edge()
    {
        var child = new MacroGraph { Entry = "fail" };
        child.Nodes.Add(new GraphNode { Id = "fail", Type = "control.fail", Parameters = new JsonObject { ["reason"] = "boom" } });
        child.Nodes.Add(new GraphNode { Id = "handler", Type = "control.note", Parameters = new JsonObject { ["note"] = "handled" } });
        child.Edges.Add(new GraphEdge { Id = "ce", Kind = GraphFields.Exec, From = new GraphPortRef { Node = "fail", Port = GraphFields.ExecOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });
        child.Edges.Add(new GraphEdge { Id = "cerr", Kind = GraphFields.Error, From = new GraphPortRef { Node = "fail", Port = GraphFields.ErrorOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });

        var caseNode = new GraphNode { Id = "case1", Type = "control.case", Parameters = new JsonObject { ["values"] = "x" } };
        caseNode.Lists["body"] = child;
        var cases = new MacroGraph { Entry = "case1" };
        cases.Nodes.Add(caseNode);

        var graph = new MacroGraph { Entry = "switch" };
        var switchNode = new GraphNode { Id = "switch", Type = "control.switch", Parameters = new JsonObject { ["switchValue"] = "x", ["switchMode"] = "equals" } };
        switchNode.Lists["cases"] = cases;
        graph.Nodes.Add(switchNode);

        var outcome = await new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(["switch", "switch/fail", "switch/handler"], outcome.Graph.ExecutedNodeIds);
    }

    [Fact]
    public async Task A_failure_inside_a_try_body_runs_the_catch_graph()
    {
        var body = new MacroGraph { Entry = "fail" };
        body.Nodes.Add(new GraphNode { Id = "fail", Type = "control.fail", Parameters = new JsonObject { ["reason"] = "boom" } });
        var caught = new MacroGraph { Entry = "caught" };
        caught.Nodes.Add(new GraphNode { Id = "caught", Type = "control.note", Parameters = new JsonObject { ["note"] = "caught" } });

        var graph = new MacroGraph { Entry = "try" };
        var tryNode = new GraphNode { Id = "try", Type = "control.try" };
        tryNode.Lists["body"] = body;
        tryNode.Lists["catch"] = caught;
        graph.Nodes.Add(tryNode);

        var outcome = await new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(["try", "try/fail", "try/caught"], outcome.Graph.ExecutedNodeIds);
    }

    [Fact]
    public async Task A_failure_inside_a_child_list_takes_its_error_edge()
    {
        var child = new MacroGraph { Entry = "fail" };
        child.Nodes.Add(new GraphNode { Id = "fail", Type = "control.fail", Parameters = new JsonObject { ["reason"] = "boom" } });
        child.Nodes.Add(new GraphNode { Id = "handler", Type = "control.note", Parameters = new JsonObject { ["note"] = "handled" } });
        child.Edges.Add(new GraphEdge { Id = "ce", Kind = GraphFields.Exec, From = new GraphPortRef { Node = "fail", Port = GraphFields.ExecOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });
        child.Edges.Add(new GraphEdge { Id = "cerr", Kind = GraphFields.Error, From = new GraphPortRef { Node = "fail", Port = GraphFields.ErrorOut }, To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn } });

        var graph = new MacroGraph { Entry = "if" };
        var branch = new GraphNode { Id = "if", Type = "control.if", Parameters = new JsonObject { ["condition"] = "true" } };
        branch.Lists["then"] = child;
        graph.Nodes.Add(branch);

        var outcome = await new MacroGraphRunner().RunAsync(graph, new MacroRunner(MacroVariables.Seed()));

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal(["if", "if/fail", "if/handler"], outcome.Graph.ExecutedNodeIds);
    }
}
