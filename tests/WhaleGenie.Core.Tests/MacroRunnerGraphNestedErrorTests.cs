using System.Collections.Generic;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Core.Variables;

namespace WhaleGenie.Core.Tests;

/// <summary>A failure inside a child graph follows the child graph's own error edge.</summary>
public class MacroRunnerGraphNestedErrorTests
{
    [Fact]
    public async Task A_failure_inside_a_child_graph_takes_its_error_edge()
    {
        var child = new ExecutableGraph
        {
            EntryId = "fail",
            Nodes =
            [
                Node("fail", "control.fail", ("reason", Formula.Text("boom"))),
                Node("handler", "control.note", ("note", Formula.Text("handled"))),
            ],
            Edges = [Exec("ce", "fail", "handler"), Error("cerr", "fail", "handler")],
        };
        var root = new ExecutableGraph
        {
            EntryId = "if",
            Nodes = [new ExecutableGraphNode
            {
                Step = new ExecutableStep
                {
                    Id = "if",
                    Type = "control.if",
                    Parameters = [new ExecutableParameter { Name = "condition", Written = Formula.Text("true") }],
                },
                Lists = new Dictionary<string, ExecutableGraph> { ["then"] = child },
            }],
            Edges = [],
        };

        var result = await new MacroRunner(new VariableStore(), new SilentRunHost()).RunGraphAsync(root);

        Assert.Equal(["if", "if/fail", "if/handler"], result.ExecutedNodeIds);
        Assert.False(result.Failed);
        Assert.True(Assert.Single(result.Failures).Handled);
    }

    private static ExecutableGraphNode Node(string id, string type, params (string Name, ExpressionNode Written)[] parameters)
        => new()
        {
            Step = new ExecutableStep
            {
                Id = id,
                Type = type,
                Parameters = [.. parameters.Select(parameter => new ExecutableParameter
                {
                    Name = parameter.Name,
                    Written = parameter.Written,
                })],
            },
        };

    private static ExecutableGraphEdge Exec(string id, string from, string to) => new()
    {
        Id = id,
        Kind = GraphPorts.Exec,
        FromNode = from,
        FromPort = GraphPorts.ExecOut,
        ToNode = to,
        ToPort = GraphPorts.ExecIn,
    };

    private static ExecutableGraphEdge Error(string id, string from, string to) => new()
    {
        Id = id,
        Kind = GraphPorts.Error,
        FromNode = from,
        FromPort = GraphPorts.ErrorOut,
        ToNode = to,
        ToPort = GraphPorts.ExecIn,
    };
}
