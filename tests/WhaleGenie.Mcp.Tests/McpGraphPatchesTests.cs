using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Mcp;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp.Tests;

/// <summary>
/// The graph patch engine is pure: a graph and a list of operations in, a new graph or the first
/// refusal out. The rules that matter are that a refusal writes nothing and that a child list is
/// only written where the action declares one.
/// </summary>
public class McpGraphPatchesTests
{
    private static MacroGraph Graph(string json = """
        {"entry":"a","nodes":[{"id":"a","type":"control.delay","x":0,"y":0,"params":{"ms":100}},
        {"id":"b","type":"control.note","x":220,"y":0}],"edges":[]}
        """)
        => GraphFile.Read(JsonNode.Parse(json)!.AsObject());

    private static JsonArray Ops(string json) => (JsonArray)JsonNode.Parse(json)!;

    [Fact]
    public void Adding_a_node_gives_it_a_free_id_and_makes_it_the_entry_of_an_empty_graph()
    {
        var empty = Graph("""{"entry":"","nodes":[],"edges":[]}""");

        var outcome = McpGraphPatches.Apply(empty, Ops("""
            [{"op":"addNode","type":"control.delay","params":{"ms":250},"title":"等一下"}]
            """));

        var node = Assert.Single(outcome.Graph!.Nodes);
        Assert.Null(outcome.Refused);
        Assert.Equal("n1", node.Id);
        Assert.Equal("control.delay", node.Type);
        Assert.Equal("等一下", node.Title);
        Assert.Equal(250, node.Parameters["ms"]!.GetValue<int>());
        Assert.Equal("n1", outcome.Graph.Entry);
        Assert.Empty(empty.Nodes);
    }

    [Fact]
    public void Removing_a_node_takes_its_edges_and_moves_the_entry()
    {
        var graph = Graph("""
            {"entry":"a","nodes":[{"id":"a","type":"control.delay"},{"id":"b","type":"control.note"}],
            "edges":[{"id":"e1","kind":"exec","from":{"node":"a","port":"exec-out"},"to":{"node":"b","port":"exec-in"}}]}
            """);

        var outcome = McpGraphPatches.Apply(graph, Ops("""[{"op":"removeNode","id":"a"}]"""));

        Assert.Null(outcome.Refused);
        Assert.Equal("b", Assert.Single(outcome.Graph!.Nodes).Id);
        Assert.Empty(outcome.Graph.Edges);
        Assert.Equal("b", outcome.Graph.Entry);
    }

    [Fact]
    public void Setting_a_node_merges_its_parameters_and_takes_out_the_ones_set_to_null()
    {
        var outcome = McpGraphPatches.Apply(Graph(), Ops("""
            [{"op":"setNode","id":"a","title":"停顿","params":{"ms":300,"note":null}}]
            """));

        var node = outcome.Graph!.Nodes.Single(candidate => candidate.Id == "a");
        Assert.Null(outcome.Refused);
        Assert.Equal("停顿", node.Title);
        Assert.Equal(300, node.Parameters["ms"]!.GetValue<int>());
        Assert.False(node.Parameters.ContainsKey("note"));
    }

    [Fact]
    public void An_edge_is_refused_unless_its_ports_fit_its_kind()
    {
        var wrong = McpGraphPatches.Apply(Graph(), Ops("""
            [{"op":"addEdge","from":{"node":"a","port":"exec-out"},"to":{"node":"b","port":"param:note"}}]
            """));
        var right = McpGraphPatches.Apply(Graph(), Ops("""
            [{"op":"addEdge","from":{"node":"a","port":"exec-out"},"to":{"node":"b","port":"exec-in"}},
             {"op":"addEdge","id":"d1","from":{"node":"a","port":"result:ended"},"to":{"node":"b","port":"param:note"}}]
            """));

        Assert.NotNull(wrong.Refused);
        Assert.Null(wrong.Graph);
        Assert.Null(right.Refused);
        Assert.Equal(["e3", "d1"], right.Graph!.Edges.Select(edge => edge.Id));
        Assert.Equal(GraphFields.Data, right.Graph.Edges[1].Kind);
    }

    [Fact]
    public void A_child_list_is_written_only_where_the_action_declares_one()
    {
        var graph = Graph("""
            {"entry":"a","nodes":[{"id":"a","type":"control.if","params":{"condition":"true"}}],"edges":[]}
            """);

        var refused = McpGraphPatches.Apply(graph, Ops("""
            [{"op":"setList","node":"a","list":"otherwise","graph":{"entry":"","nodes":[],"edges":[]}}]
            """));
        var written = McpGraphPatches.Apply(graph, Ops("""
            [{"op":"setList","node":"a","list":"then","graph":{"entry":"x","nodes":[{"id":"x","type":"control.note"}],"edges":[]}}]
            """));

        Assert.NotNull(refused.Refused);
        Assert.Null(refused.Graph);
        Assert.Null(written.Refused);
        Assert.Equal("x", written.Graph!.Nodes.Single().Lists["then"].Entry);
    }

    [Fact]
    public void A_refusal_leaves_the_graph_as_it_was()
    {
        var graph = Graph();

        var outcome = McpGraphPatches.Apply(graph, Ops("""
            [{"op":"setEntry","node":"b"},
             {"op":"setNode","id":"nope","title":"x"},
             {"op":"removeNode","id":"a"}]
            """));

        Assert.Null(outcome.Graph);
        Assert.Equal(McpErrors.BadPatch, outcome.Refused!.Code);
        // The second operation is the one that does not fit; the first one is not left behind.
        Assert.Equal(2, outcome.Refused.Details?.GetType().GetProperty("index")?.GetValue(outcome.Refused.Details));
        Assert.Equal(2, graph.Nodes.Count);
        Assert.Equal("a", graph.Entry);
        Assert.Equal("a", graph.Nodes[0].Id);
    }

    [Fact]
    public void An_unknown_op_and_an_unknown_action_are_named()
    {
        var unknownOp = McpGraphPatches.Apply(Graph(), Ops("""[{"op":"insert","step":{}}]"""));
        var unknownAction = McpGraphPatches.Apply(Graph(), Ops("""[{"op":"addNode","type":"does.not.exist"}]"""));

        Assert.Equal(McpErrors.BadPatch, unknownOp.Refused!.Code);
        Assert.Contains("insert", unknownOp.Refused.Message);
        Assert.Equal(McpErrors.UnknownAction, unknownAction.Refused!.Code);
    }
}
