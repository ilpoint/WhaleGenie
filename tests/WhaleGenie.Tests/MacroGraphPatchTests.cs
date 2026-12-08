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
        var edge = new GraphEdge
        {
            Id = "e1",
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = "a", Port = "result:ended" },
            To = new GraphPortRef { Node = "b", Port = "param:ms" },
        };

        var patched = MacroGraphRunner.Patch(target, [edge], [source]);

        Assert.Equal("resultName", patched.Text("ms"));
        Assert.True(patched.Written("ms") is VariableNode);
    }

    [Fact]
    public void A_plain_step_without_a_data_edge_is_unchanged()
    {
        var step = new ExecutableStep { Type = "y", Id = "b", Parameters = [] };

        var patched = MacroGraphRunner.Patch(step, [], []);

        Assert.Equal(step.Id, patched.Id);
        Assert.Equal(step.Type, patched.Type);
        Assert.Empty(patched.Parameters);
    }
}