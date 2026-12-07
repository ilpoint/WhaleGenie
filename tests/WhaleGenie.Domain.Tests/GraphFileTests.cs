using System;
using System.IO;
using System.Text.Json.Nodes;
using WhaleGenie.Models;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// The graph file shape: a document written and read back has to keep every node, edge, child
/// graph and layout field exactly. These cases are the cross-language fixture source as well.
/// </summary>
public class GraphFileTests
{
    [Fact]
    public void Graph_round_trips_nodes_edges_children_groups_and_viewport()
    {
        var graph = new MacroGraph
        {
            Entry = "if1",
            Viewport = new GraphViewport { Tx = 12, Ty = -8, Zoom = 1.25 },
        };
        graph.Groups.Add(new GraphGroup
        {
            Id = "g1",
            Label = "前处理",
            X = 80,
            Y = 40,
            Width = 560,
            Height = 220,
        });

        var ifNode = new GraphNode
        {
            Id = "if1",
            Type = "control.if",
            Title = "IF",
            X = 100,
            Y = 80,
            Parameters = new JsonObject { ["condition"] = "sys.mouseX > 0" },
            Meta = new JsonObject { ["enabled"] = true },
        };
        var then = new MacroGraph { Entry = "loop1" };
        var loop = new GraphNode
        {
            Id = "loop1",
            Type = "control.repeat",
            Title = "LOOP",
            X = 0,
            Y = 0,
        };
        var body = new MacroGraph { Entry = "a1" };
        body.Nodes.Add(new GraphNode
        {
            Id = "a1",
            Type = "input.mouseClick",
            Title = "点击",
            X = 0,
            Y = 0,
            Parameters = new JsonObject { ["button"] = "Left", ["x"] = 640, ["y"] = 360 },
        });
        loop.Lists["body"] = body;
        then.Nodes.Add(loop);
        ifNode.Lists["then"] = then;
        graph.Nodes.Add(ifNode);
        graph.Nodes.Add(new GraphNode { Id = "out1", Type = "window.activate", X = 640, Y = 80 });
        graph.Edges.Add(new GraphEdge
        {
            Id = "e1",
            From = new GraphPortRef { Node = "if1", Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = "out1", Port = GraphFields.ExecIn },
        });
        graph.Edges.Add(new GraphEdge
        {
            Id = "e2",
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = "a1", Port = "result:x" },
            To = new GraphPortRef { Node = "out1", Port = "param:x" },
        });

        var written = GraphFile.Write(graph);
        var read = GraphFile.Read(written);

        Assert.True(JsonNode.DeepEquals(written, read.ToJson()));
        Assert.Equal("if1", read.Entry);
        Assert.Equal(1.25, read.Viewport.Zoom);
        Assert.Equal("前处理", read.Groups[0].Label);
        Assert.Equal("loop1", read.Nodes[0].Lists["then"].Entry);
        Assert.Equal("a1", read.Nodes[0].Lists["then"].Nodes[0].Lists["body"].Entry);
        Assert.Equal(GraphFields.Data, read.Edges[1].Kind);
    }

    [Fact]
    public void Graph_without_optional_layout_stays_minimal()
    {
        var graph = new MacroGraph { Entry = "n1" };
        graph.Nodes.Add(new GraphNode { Id = "n1", Type = "control.delay" });

        var json = GraphFile.Write(graph);

        Assert.Equal("n1", json[GraphFields.Entry]!.GetValue<string>());
        Assert.Null(json[GraphFields.Groups]);
        Assert.DoesNotContain("\"title\"", json.ToJsonString());
        Assert.DoesNotContain("\"params\"", json.ToJsonString());
        Assert.DoesNotContain("\"lists\"", json.ToJsonString());
    }

    [Fact]
    public void Missing_graph_reads_as_an_empty_graph()
    {
        var graph = GraphFile.Read(null);

        Assert.Empty(graph.Entry);
        Assert.Empty(graph.Nodes);
        Assert.Empty(graph.Edges);
        Assert.Equal(1, graph.Viewport.Zoom);
    }

    [Fact]
    public void Package_format_version_is_raised_for_the_graph_shape()
    {
        Assert.Equal(35, WhaleGenie.Storage.MacroPackage.FormatVersion);
    }

    [Fact]
    public void The_typescript_fixture_reads_and_writes_the_same_shape()
    {
        var json = JsonNode.Parse(File.ReadAllText(FixturePath()))!.AsObject();
        var graph = GraphFile.Read(json);

        Assert.Equal("if1", graph.Entry);
        Assert.Equal("loop1", graph.Nodes[0].Lists["then"].Entry);
        Assert.Equal("a1", graph.Nodes[0].Lists["then"].Nodes[0].Lists["body"].Entry);
        Assert.Equal(2, graph.Edges.Count);
        Assert.True(JsonNode.DeepEquals(json, GraphFile.Write(graph)));
    }

    private static string FixturePath()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null
            && !Directory.Exists(Path.Combine(directory.FullName, "webui", "tests", "fixtures", "graph")))
        {
            directory = directory.Parent;
        }

        Assert.NotNull(directory);
        return Path.Combine(directory!.FullName, "webui", "tests", "fixtures", "graph", "two-node.json");
    }
}
