using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;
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
        graph.Nodes.Add(new GraphNode { Id = "a", Type = "input.keyPress" });

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.MissingParameter);
        Assert.Equal("key", problem.Detail);
    }

    [Fact]
    public void A_data_edge_can_supply_a_required_parameter()
    {
        var graph = Graph("encode");
        graph.Nodes.Add(Encode("encode"));
        graph.Nodes.Add(new GraphNode { Id = "press", Type = "input.keyPress" });
        graph.Edges.Add(Exec("e1", "encode", "press"));
        graph.Edges.Add(Data("d1", "encode", "result:encoded", "press", "param:key"));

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

    [Fact]
    public void A_hidden_action_stands_only_where_a_child_list_names_it()
    {
        var branch = new GraphNode
        {
            Id = "if1",
            Type = "control.if",
            Parameters = new JsonObject { ["condition"] = "true" },
        };
        branch.Lists["then"] = Graph("c1");
        branch.Lists["then"].Nodes.Add(Case("c1"));
        var nested = Graph("if1");
        nested.Nodes.Add(branch);

        var problem = Assert.Single(
            GraphValidator.Validate(nested),
            candidate => candidate.Code == GraphProblemCode.HiddenAction);
        Assert.Equal("c1", problem.NodeId);

        var loose = Graph("c1");
        loose.Nodes.Add(Case("c1"));

        Assert.Contains(GraphProblemCode.HiddenAction, Codes(loose));
    }

    [Fact]
    public void A_hidden_action_named_by_its_list_is_at_home()
    {
        var graph = Graph("sw");
        var node = new GraphNode
        {
            Id = "sw",
            Type = "control.switch",
            Parameters = new JsonObject { ["switchMode"] = "value" },
        };
        node.Lists["cases"] = Graph("c1");
        node.Lists["cases"].Nodes.Add(Case("c1"));
        graph.Nodes.Add(node);

        Assert.DoesNotContain(GraphProblemCode.HiddenAction, Codes(graph));
    }

    [Fact]
    public void An_error_edge_routes_a_failure_to_a_handler()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Nodes.Add(Sequence("handler"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Error("err", "a", "handler"));
        graph.Edges.Add(Exec("e2", "handler", "b"));

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void An_error_edge_with_a_normal_port_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("handler"));
        graph.Edges.Add(new GraphEdge
        {
            Id = "err",
            Kind = GraphFields.Error,
            From = new GraphPortRef { Node = "a", Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn },
        });

        Assert.Contains(GraphProblemCode.ErrorPort, Codes(graph));
    }

    [Fact]
    public void A_second_error_edge_from_one_node_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("one"));
        graph.Nodes.Add(Sequence("two"));
        graph.Edges.Add(Error("e1", "a", "one"));
        graph.Edges.Add(Error("e2", "a", "two"));

        Assert.Contains(GraphProblemCode.ErrorEdgeMultiple, Codes(graph));
    }

    [Fact]
    public void A_second_normal_execution_edge_from_one_node_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Nodes.Add(Sequence("c"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Exec("e2", "a", "c"));

        Assert.Contains(GraphProblemCode.ExecOutMultiple, Codes(graph));
    }

    [Fact]
    public void A_cycle_through_an_error_edge_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Error("err", "b", "a"));

        Assert.Contains(GraphProblemCode.Cycle, Codes(graph));
    }

    private static MacroGraph Graph(string entry) => new() { Entry = entry };

    private static GraphNode Sequence(string id)
        => new() { Id = id, Type = "control.sequence" };

    private static GraphNode Case(string id)
        => new()
        {
            Id = id,
            Type = "control.case",
            Parameters = new JsonObject { ["values"] = "1" },
        };

    private static GraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            From = new GraphPortRef { Node = from, Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
        };

    private static string[] Codes(MacroGraph graph)
        => GraphValidator.Validate(graph).Select(problem => problem.Code).ToArray();

    [Fact]
    public void A_data_edge_back_to_an_earlier_node_is_not_a_cycle_but_is_out_of_order()
    {
        // A data edge does not order the run, so it cannot make an order impossible; what it can do
        // is read a value nothing has written yet, which is its own problem.
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a"));
        graph.Nodes.Add(Encode("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Data("d1", "b", "result:encoded", "a", "param:dataText"));

        var codes = Codes(graph);
        Assert.DoesNotContain(GraphProblemCode.Cycle, codes);
        Assert.Contains(GraphProblemCode.DataSourceOrder, codes);
    }

    [Fact]
    public void A_data_edge_from_a_branch_that_does_not_run_first_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a"));
        graph.Nodes.Add(Encode("b"));
        graph.Nodes.Add(Encode("c"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Exec("e2", "a", "c"));
        graph.Edges.Add(Data("d1", "c", "result:encoded", "b", "param:dataText"));

        Assert.Contains(GraphProblemCode.DataSourceOrder, Codes(graph));
    }

    [Fact]
    public void A_data_edge_reading_a_result_the_upstream_does_not_name_is_reported()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a", named: false));
        graph.Nodes.Add(Encode("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:dataText"));

        Assert.Contains(GraphProblemCode.DataSourceUnnamed, Codes(graph));
    }

    [Fact]
    public void A_data_edge_between_shapes_that_do_not_fit_is_reported()
    {
        // Text into a number: the ports exist, the values do not fit.
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a"));
        graph.Nodes.Add(new GraphNode { Id = "b", Type = "control.delay", Parameters = new JsonObject { ["ms"] = 1 } });
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:ms"));

        Assert.Contains(GraphProblemCode.DataTypeMismatch, Codes(graph));
    }

    [Fact]
    public void A_named_result_of_a_fitting_shape_that_runs_first_passes()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a"));
        graph.Nodes.Add(Encode("b"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:dataText"));

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_record_result_may_feed_a_point_parameter()
    {
        // A window record carries x and y as the middle of the window, so it can stand in for a
        // point; whether it does is the run's question, not the gate's.
        var graph = RecordInto("vision.getPixel", "place", new JsonObject { ["anchorMode"] = "screen" });

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_record_result_may_feed_a_rect_parameter()
    {
        var graph = RecordInto("vision.capture", "rect", new JsonObject { ["anchorMode"] = "screen" });

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_record_result_may_feed_a_window_rule_parameter()
    {
        var graph = RecordInto("window.activate", "window", new JsonObject());

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_record_result_into_a_number_parameter_is_still_a_mismatch()
    {
        // window.move's x is one number; a record is a set of fields and is not let in.
        var graph = RecordInto("window.move", "x", new JsonObject());

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.DataTypeMismatch);
        Assert.Equal("Record -> Number", problem.Detail);
    }

    [Fact]
    public void A_record_result_into_a_text_parameter_is_still_a_mismatch()
    {
        var graph = RecordInto("vision.capture", "path", new JsonObject { ["anchorMode"] = "screen" });

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.DataTypeMismatch);
        Assert.Equal("Record -> Text", problem.Detail);
    }

    [Fact]
    public void A_text_result_still_fits_a_choice_parameter()
    {
        // The rule that was already there: text into a choice is let in.
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a"));
        graph.Nodes.Add(new GraphNode
        {
            Id = "b",
            Type = "vision.getPixel",
            Parameters = new JsonObject { ["anchorMode"] = "screen" },
        });
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:anchorMode"));

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_number_result_into_a_point_parameter_is_still_a_mismatch()
    {
        // Only a record is read field by field; a number is not a point whatever its value.
        var graph = Graph("a");
        graph.Nodes.Add(new GraphNode
        {
            Id = "a",
            Type = "vision.getPixel",
            Parameters = new JsonObject
            {
                ["anchorMode"] = "screen",
                ["returns"] = new JsonArray
                {
                    new JsonObject { [FieldNames.Key] = "number", [FieldNames.Name] = "read" },
                },
            },
        });
        graph.Nodes.Add(new GraphNode
        {
            Id = "b",
            Type = "vision.getPixel",
            Parameters = new JsonObject { ["anchorMode"] = "screen" },
        });
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(Data("d1", "a", "result:number", "b", "param:place"));

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.DataTypeMismatch);
        Assert.Equal("Number -> Point", problem.Detail);
    }

    [Fact]
    public void A_record_result_may_feed_a_region_parameter()
    {
        var graph = RecordInto("vision.findImage", "region", new JsonObject());

        Assert.DoesNotContain(GraphProblemCode.DataTypeMismatch, Codes(graph));
    }

    [Fact]
    public void A_record_result_into_another_row_table_is_still_a_mismatch()
    {
        var graph = RecordInto("vision.findImage", "images", new JsonObject());

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.DataTypeMismatch);
        Assert.Equal("Record -> Rows", problem.Detail);
    }

    [Fact]
    public void A_pin_on_a_parameter_a_result_could_feed_is_accepted()
    {
        var graph = Graph("a");
        var node = Sequence("a");
        node.Pins.Add("label");
        graph.Nodes.Add(node);

        Assert.Empty(GraphValidator.Validate(graph));
    }

    [Fact]
    public void A_pin_on_a_parameter_no_result_could_feed_is_reported()
    {
        var graph = Graph("a");
        var node = Sequence("a");
        node.Pins.Add("steps");
        graph.Nodes.Add(node);

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.PinNotLinkable);
        Assert.Equal("a", problem.NodeId);
        Assert.Equal("steps", problem.Detail);
    }

    [Fact]
    public void A_pin_on_a_parameter_the_action_does_not_have_is_reported()
    {
        var graph = Graph("a");
        var node = Sequence("a");
        node.Pins.Add("nope");
        graph.Nodes.Add(node);

        Assert.Contains(GraphProblemCode.PinNotLinkable, Codes(graph));
    }

    [Fact]
    public void Two_data_edges_into_one_parameter_are_reported_on_the_second_edge()
    {
        var graph = Graph("a");
        graph.Nodes.Add(Encode("a"));
        graph.Nodes.Add(Encode("b"));
        graph.Nodes.Add(new GraphNode
        {
            Id = "c",
            Type = "control.delay",
            Parameters = new JsonObject { ["ms"] = 1 },
        });
        graph.Edges.Add(Exec("e1", "a", "c"));
        graph.Edges.Add(Exec("e2", "b", "c"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "c", "param:ms"));
        graph.Edges.Add(Data("d2", "b", "result:encoded", "c", "param:ms"));

        var problem = Assert.Single(
            GraphValidator.Validate(graph),
            candidate => candidate.Code == GraphProblemCode.DataPortMultiple);
        Assert.Equal("d2", problem.EdgeId);
    }

    /// <summary>
    /// A graph whose window.info hands its window record to one parameter of one action, with the
    /// rest of that action's required parameters written down.
    /// </summary>
    private static MacroGraph RecordInto(string action, string parameter, JsonObject written)
    {
        var graph = Graph("info");
        graph.Nodes.Add(new GraphNode
        {
            Id = "info",
            Type = "window.info",
            Parameters = new JsonObject
            {
                ["returns"] = new JsonArray
                {
                    new JsonObject { [FieldNames.Key] = "window", [FieldNames.Name] = "found" },
                },
            },
        });
        graph.Nodes.Add(new GraphNode { Id = "next", Type = action, Parameters = written });
        graph.Edges.Add(Exec("e1", "info", "next"));
        graph.Edges.Add(Data("d1", "info", "result:window", "next", "param:" + parameter));
        return graph;
    }

    private static GraphNode Encode(string id, bool named = true)
    {
        var node = new GraphNode
        {
            Id = id,
            Type = "data.base64Encode",
            Parameters = new JsonObject { ["dataText"] = "x" },
        };
        if (named)
        {
            node.Parameters["returns"] = new JsonArray
            {
                new JsonObject { [FieldNames.Key] = "encoded", [FieldNames.Name] = "b64" },
            };
        }

        return node;
    }

    private static GraphEdge Error(string id, string from, string to)
        => new()
        {
            Id = id,
            Kind = GraphFields.Error,
            From = new GraphPortRef { Node = from, Port = GraphFields.ErrorOut },
            To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
        };

    private static GraphEdge Data(string id, string from, string fromPort, string to, string toPort)
        => new()
        {
            Id = id,
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = from, Port = fromPort },
            To = new GraphPortRef { Node = to, Port = toPort },
        };
}
