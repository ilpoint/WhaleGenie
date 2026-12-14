using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Runtime;

namespace WhaleGenie.Tests;

/// <summary>
/// The file-to-runtime seam: an error edge stays an error edge in the executable graph, and the
/// tree projection does not let either data edges or error edges order the steps.
/// </summary>
public class GraphErrorConversionTests
{
    [Fact]
    public void An_error_edge_reaches_the_executable_graph_unchanged()
    {
        var graph = ErrorGraph();

        var executable = MacroGraphConverter.ToExecutable(graph);

        var error = Assert.Single(executable.Edges, edge => edge.Kind == GraphPorts.Error);
        Assert.Equal("a", error.FromNode);
        Assert.Equal(GraphPorts.ErrorOut, error.FromPort);
        Assert.Equal("handler", error.ToNode);
        Assert.Equal(GraphPorts.ExecIn, error.ToPort);
    }

    [Fact]
    public void The_tree_projection_orders_only_normal_execution_edges()
    {
        var graph = ErrorGraph();

        var ids = MacroGraphSteps.ToSteps(graph).Select(step => step.Id).ToArray();

        Assert.Equal(["a", "b", "handler"], ids);
    }

    private static MacroGraph ErrorGraph()
    {
        var graph = new MacroGraph { Entry = "a" };
        graph.Nodes.Add(Sequence("a"));
        graph.Nodes.Add(Sequence("b"));
        graph.Nodes.Add(Sequence("handler"));
        graph.Edges.Add(Exec("e1", "a", "b"));
        graph.Edges.Add(new GraphEdge
        {
            Id = "err",
            Kind = GraphFields.Error,
            From = new GraphPortRef { Node = "a", Port = GraphFields.ErrorOut },
            To = new GraphPortRef { Node = "handler", Port = GraphFields.ExecIn },
        });
        return graph;
    }

    private static GraphNode Sequence(string id)
        => new() { Id = id, Type = "control.sequence" };

    private static GraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            Kind = GraphFields.Exec,
            From = new GraphPortRef { Node = from, Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
        };
}