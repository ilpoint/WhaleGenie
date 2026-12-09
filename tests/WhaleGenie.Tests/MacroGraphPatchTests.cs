using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Models;
using WhaleGenie.Runtime;

namespace WhaleGenie.Tests;

public class MacroGraphPatchTests
{
    [Fact]
    public void A_data_edge_turns_the_downstream_parameter_into_the_upstream_return_name()
    {
        var returns = new ExecutableParameter
        {
            Name = "returns",
            Rows =
            [
                new Dictionary<string, ExpressionNode>
                {
                    [FieldNames.Key] = Formula.Text("ended"),
                    [FieldNames.Name] = Formula.Text("resultName"),
                },
            ],
        };
        var source = new ExecutableStep { Type = "x", Id = "a", Parameters = [returns] };
        var target = new ExecutableStep { Type = "y", Id = "b", Parameters = [] };
        var graph = Graph(("a", "x"), ("b", "y"));
        graph.Edges.Add(Data("e1", "a", "result:ended", "b", "param:ms"));

        var patched = MacroGraphRunner.Patch(target, graph, [source]);

        Assert.Equal("resultName", patched.Text("ms"));
        Assert.True(patched.Written("ms") is VariableNode);
    }

    [Fact]
    public void A_plain_step_without_a_data_edge_is_unchanged()
    {
        var step = new ExecutableStep { Type = "y", Id = "b", Parameters = [] };
        var graph = Graph(("b", "y"));

        var patched = MacroGraphRunner.Patch(step, graph, []);

        Assert.Equal(step.Id, patched.Id);
        Assert.Equal(step.Type, patched.Type);
        Assert.Empty(patched.Parameters);
    }

    [Fact]
    public void A_data_edge_inside_a_child_list_is_patched_against_that_list()
    {
        // A child list is a graph of its own, so its edges are patched against its own steps.
        var returns = new ExecutableParameter
        {
            Name = "returns",
            Rows =
            [
                new Dictionary<string, ExpressionNode>
                {
                    [FieldNames.Key] = Formula.Text("encoded"),
                    [FieldNames.Name] = Formula.Text("b64"),
                },
            ],
        };
        var source = new ExecutableStep { Type = "x", Id = "a", Parameters = [returns] };
        var target = new ExecutableStep { Type = "y", Id = "b", Parameters = [] };
        var list = new ExecutableParameter { Name = "then", Steps = [source, target] };

        var child = Graph(("a", "x"), ("b", "y"));
        child.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:value"));
        var parent = new GraphNode { Id = "if1", Type = "control.if" };
        parent.Lists["then"] = child;
        var graph = new MacroGraph { Entry = "if1" };
        graph.Nodes.Add(parent);

        var step = new ExecutableStep { Type = "control.if", Id = "if1", Parameters = [list] };

        var patched = MacroGraphRunner.Patch(step, graph, []);

        var then = patched.Parameters.Single(parameter => parameter.Name == "then");
        Assert.Equal("b64", then.Steps[1].Text("value"));
    }

    [Fact]
    public void A_data_edge_reading_a_result_the_upstream_does_not_name_is_refused()
    {
        var source = new ExecutableStep { Type = "x", Id = "a", Parameters = [] };
        var target = new ExecutableStep { Type = "y", Id = "b", Parameters = [] };
        var graph = Graph(("a", "x"), ("b", "y"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:value"));

        Assert.Throws<InvalidOperationException>(() => MacroGraphRunner.Patch(target, graph, [source]));
    }

    [Fact]
    public void A_data_edge_reading_a_node_that_has_not_run_is_refused()
    {
        var target = new ExecutableStep { Type = "y", Id = "b", Parameters = [] };
        var graph = Graph(("a", "x"), ("b", "y"));
        graph.Edges.Add(Data("d1", "a", "result:encoded", "b", "param:value"));

        Assert.Throws<InvalidOperationException>(() => MacroGraphRunner.Patch(target, graph, []));
    }

    private static MacroGraph Graph(params (string Id, string Type)[] nodes)
    {
        var graph = new MacroGraph { Entry = nodes.Length > 0 ? nodes[0].Id : string.Empty };
        foreach (var (id, type) in nodes)
        {
            graph.Nodes.Add(new GraphNode { Id = id, Type = type });
        }

        return graph;
    }

    private static GraphEdge Data(string id, string from, string fromPort, string to, string toPort)
        => new()
        {
            Id = id,
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = from, Port = fromPort },
            To = new GraphPortRef { Node = to, Port = toPort },
        };
}
