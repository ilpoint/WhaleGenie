using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Models;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// The runtime gate for a macro graph: each rule has a passing case and a failing one, including
/// the nested subgraphs a container node carries.
/// </summary>
public class GraphValidatorTests
{
    [Fact]
    public void A_linear_sequence_is_valid()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_missing_entry_is_reported()
    {
        var graph = Graph(string.Empty);
        graph.Nodes.Add(Sequence("a"));

        Assert.Contains(GraphProblemCode.EntryMissing, Codes(graph));
    }

    [Fact]
    public void An_entry_outside_the_nodes_is_reported()
    {
        var graph = Graph("ghost");
        graph.Nodes.Add(Sequence("a"));

        Assert.Contains(GraphProblemCode.EntryNotInGraph, Codes(graph));
    }

    [Fact]
    public void A_duplicate_node_id_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("a"));

        Assert.Contains(GraphProblemCode.DuplicateNodeId, Codes(graph));
    }

    [Fact]
    public void An_unknown_action_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(new GraphNode { Id = "a", Type = "does.not.exist" });

        Assert.Contains(GraphProblemCode.UnknownAction, Codes(graph));
    }

    [Fact]
    public void A_required_parameter_left_out_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.delay" });

        Assert.Contains(GraphProblemCode.MissingParameter, Codes(graph));
    }

    [Fact]
    public void A_data_edge_can_supply_a_required_parameter()
    {
        var graph = Graph("repeat");
        graph.Nodes.Add(new GraphNode
        {
            Id = "repeat",
            Type = "control.repeat",
            Parameters = new JsonObject { ["times"] = 2, ["intervalMs"] = 10 },
        });
        graph.Nodes.Add(new GraphNode { Id = "delay", Type = "control.delay" });
        graph.Edges.Add(Exec("e1", "repeat", "delay"));
        graph.Edges.Add(new GraphEdge
        {
            Id = "e2",
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = "repeat", Port = "result:ended" },
            To = new GraphPortRef { Node = "delay", Port = "param:ms" },
        });

        Assert.DoesNotContain(
            GraphValidator.Validate(graph),
            problem => problem.Code == GraphProblemCode.MissingParameter);
    }

    [Fact]
    public void An_unknown_child_list_is_reported()
    {
        var graph = Graph("if1");
        var node = new GraphNode
        {
            Id = "if1",
            Type = "control.if",
            Parameters = new JsonObject { ["condition"] = "true" },
        };
        node.Lists["bogus"] = Graph("c");
        node.Lists["bogus"].Nodes.Add(Sequence("c"));
        graph.Nodes.Add(node);

        Assert.Contains(GraphProblemCode.UnknownChildList, Codes(graph));
    }

    [Fact]
    public void A_child_action_not_allowed_by_the_list_is_reported()
    {
        var graph = Graph("sw");
        var node = new GraphNode
        {
            Id = "sw",
            Type = "control.switch",
            Parameters = new JsonObject { ["switchMode"] = "value" },
        };
        node.Lists["cases"] = Graph("c");
        node.Lists["cases"].Nodes.Add(Sequence("c"));
        graph.Nodes.Add(node);

        Assert.Contains(GraphProblemCode.ChildActionNotAllowed, Codes(graph));
    }

    [Fact]
    public void A_nested_graph_is_checked_too()
    {
        var graph = Graph("if1");
        var node = new GraphNode
        {
            Id = "if1",
            Type = "control.if",
            Parameters = new JsonObject { ["condition"] = "true" },
        };
        node.Lists["then"] = Graph(string.Empty);
        node.Lists["then"].Nodes.Add(Sequence("c"));
        graph.Nodes.Add(node);

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.EntryMissing);
        Assert.Contains("then", problem.Detail);
    }

    [Fact]
    public void An_edge_to_a_missing_node_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Edges.Add(Exec("e1", "a", "ghost"));

        Assert.Contains(GraphProblemCode.EdgeEndpointMissing, Codes(graph));
    }

    [Fact]
    public void An_exec_edge_with_a_data_port_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Edges.Add(new GraphEdge
        {
            Id = "e1",
            From = new GraphPortRef { Node = "a", Port = "result:x" },
            To = new GraphPortRef { Node = "b", Port = GraphFields.ExecIn },
        });

        Assert.Contains(GraphProblemCode.ExecPort, Codes(graph));
    }

    [Fact]
    public void A_node_without_an_incoming_exec_edge_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));

        Assert.Contains(GraphProblemCode.NoIncomingExec, Codes(graph));
    }

    [Fact]
    public void An_entry_with_an_incoming_exec_edge_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Edges.Add(Exec("e1", "b", "a"));
        graph.Edges.Add(Exec("e2", "a", "b"));

        Assert.Contains(GraphProblemCode.EntryHasIncoming, Codes(graph));
    }

    [Fact]
    public void A_cycle_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Exec("e2", "b", "a"));

        Assert.Contains(GraphProblemCode.Cycle, Codes(graph));
    }

    [Fact]
    public void A_duplicate_edge_id_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Exec("e1", "a", "b"));

        Assert.Contains(GraphProblemCode.DuplicateEdgeId, Codes(graph));
    }

    private static MacroGraph Graph(string entry) => new() { Entry = entry };

    private static GraphNode Sequence(string id)
        => new() { Id = id, Type = "control.sequence" };

    private static GraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            From = new GraphPortRef { Node = from, Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
        };

    private static string[] Codes(MacroGraph graph)
        => GraphValidator.Validate(graph).Select(problem => problem.Code).ToArray();
}
