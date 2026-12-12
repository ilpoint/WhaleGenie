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

    /// <summary>
    /// Actions whose ports are real ones of the catalogue: a wait that returns a number, a delay and
    /// a note that take one, two finds and a capture for records, rectangles and regions, a click
    /// for a place, a window rule and a choice.
    /// </summary>
    private static MacroGraph Wired() => Graph("""
        {"entry":"w","nodes":[{"id":"w","type":"control.waitUntil","x":0,"y":0},
        {"id":"d","type":"control.delay","x":220,"y":0},
        {"id":"n","type":"control.note","x":440,"y":0},
        {"id":"f","type":"vision.findImage","x":660,"y":0},
        {"id":"g","type":"vision.findImage","x":880,"y":0},
        {"id":"r","type":"vision.findColor","x":1100,"y":0},
        {"id":"c","type":"vision.capture","x":1320,"y":0},
        {"id":"k","type":"input.mouseClick","x":1540,"y":0}],"edges":[]}
        """);

    private static GraphPatchOutcome Join(MacroGraph graph, string from, string fromPort, string to, string toPort)
        => McpGraphPatches.Apply(graph, Ops(
            $"[{{\"op\":\"addEdge\",\"from\":{{\"node\":\"{from}\",\"port\":\"{fromPort}\"}},"
            + $"\"to\":{{\"node\":\"{to}\",\"port\":\"{toPort}\"}}}}]"));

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
        var right = McpGraphPatches.Apply(Wired(), Ops("""
            [{"op":"addEdge","from":{"node":"w","port":"exec-out"},"to":{"node":"d","port":"exec-in"}},
             {"op":"addEdge","id":"d1","from":{"node":"w","port":"result:elapsed"},"to":{"node":"d","port":"param:ms"}}]
            """));

        Assert.NotNull(wrong.Refused);
        Assert.Null(wrong.Graph);
        Assert.Null(right.Refused);
        Assert.Equal(2, right.Graph!.Edges.Count);
        Assert.Equal("d1", right.Graph.Edges[1].Id);
        Assert.Equal(GraphFields.Data, right.Graph.Edges[1].Kind);
    }

    [Fact]
    public void A_data_edge_is_refused_for_a_port_an_action_does_not_declare()
    {
        var noResult = Join(Wired(), "w", "result:ended", "d", "param:ms");
        var noParameter = Join(Wired(), "w", "result:elapsed", "d", "param:steps");
        var noReturns = Join(Wired(), "d", "result:ms", "d", "param:ms");

        foreach (var outcome in new[] { noResult, noParameter, noReturns })
        {
            Assert.Equal(McpErrors.BadPatch, outcome.Refused!.Code);
            Assert.Contains("do not declare", outcome.Refused.Message);
            Assert.Null(outcome.Graph);
        }
    }

    [Fact]
    public void A_data_edge_is_refused_when_the_value_does_not_fit_the_parameter()
    {
        var numberToText = Join(Wired(), "w", "result:elapsed", "n", "param:note");
        var boolToPlace = Join(Wired(), "f", "result:found", "k", "param:place");
        var recordToChoice = Join(Wired(), "f", "result:match", "k", "param:button");

        foreach (var outcome in new[] { numberToText, boolToPlace, recordToChoice })
        {
            Assert.Equal(McpErrors.BadPatch, outcome.Refused!.Code);
            Assert.Null(outcome.Graph);
        }

        Assert.Contains("Number", numberToText.Refused!.Message);
        Assert.Contains("Text", numberToText.Refused!.Message);
    }

    [Fact]
    public void A_record_result_feeds_a_point_a_rectangle_a_window_rule_and_a_region()
    {
        var graph = Wired();

        foreach (var (to, port) in new[]
                 {
                     ("k", "param:place"), ("c", "param:rect"), ("k", "param:window"), ("g", "param:region"),
                 })
        {
            var outcome = Join(graph, "f", "result:match", to, port);

            Assert.Null(outcome.Refused);
            Assert.Single(outcome.Graph!.Edges);
        }
    }

    [Fact]
    public void A_text_result_feeds_a_choice_parameter()
    {
        var outcome = Join(Wired(), "f", "result:method", "k", "param:button");

        Assert.Null(outcome.Refused);
        Assert.Single(outcome.Graph!.Edges);
    }

    [Fact]
    public void A_parameter_takes_one_data_edge()
    {
        var fed = Join(Wired(), "w", "result:elapsed", "d", "param:ms").Graph!;
        var second = Join(fed, "r", "result:coverage", "d", "param:ms");

        Assert.Equal(McpErrors.BadPatch, second.Refused!.Code);
        Assert.Contains("already feeds", second.Refused.Message);
        Assert.Null(second.Graph);
        // One source per parameter, not one per node: the same result may feed another parameter.
        Assert.Null(Join(fed, "r", "result:coverage", "k", "param:x").Refused);
    }

    [Fact]
    public void Setting_pins_keeps_each_parameter_once_in_the_order_given()
    {
        var outcome = McpGraphPatches.Apply(Wired(), Ops("""
            [{"op":"setNode","id":"w","pins":["condition","intervalMs","condition"]}]
            """));

        Assert.Null(outcome.Refused);
        var node = outcome.Graph!.Nodes.Single(candidate => candidate.Id == "w");
        Assert.Equal(["condition", "intervalMs"], node.Pins);
    }

    [Fact]
    public void Pins_that_no_result_could_feed_are_refused_and_write_nothing()
    {
        var graph = Wired();

        foreach (var pins in new[] { """["returns"]""", """["nope"]""", """["ms"]""", "\"ms\"" })
        {
            var outcome = McpGraphPatches.Apply(graph, Ops($$"""[{"op":"setNode","id":"w","pins":{{pins}}}]"""));

            Assert.Equal(McpErrors.BadPatch, outcome.Refused!.Code);
            Assert.Null(outcome.Graph);
        }

        Assert.Empty(graph.Nodes.Single(node => node.Id == "w").Pins);
    }

    [Fact]
    public void Setting_pins_again_replaces_what_was_there()
    {
        var pinned = McpGraphPatches.Apply(Wired(), Ops("""
            [{"op":"setNode","id":"w","pins":["condition"]}]
            """)).Graph!;
        var cleared = McpGraphPatches.Apply(pinned, Ops("""[{"op":"setNode","id":"w","pins":[]}]""")).Graph!;

        Assert.Equal(["condition"], pinned.Nodes.Single(node => node.Id == "w").Pins);
        Assert.Empty(cleared.Nodes.Single(node => node.Id == "w").Pins);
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
