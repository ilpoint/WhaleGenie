using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;

namespace WhaleGenie.Models;

/// <summary>
/// One macro graph: the entry node, its nodes and edges, the optional layout groups and the
/// viewport. The graph is the executable document; the view is only one projection of it.
/// </summary>
public sealed class MacroGraph
{
    public string Entry { get; set; } = string.Empty;

    public List<GraphNode> Nodes { get; } = [];

    public List<GraphEdge> Edges { get; } = [];

    public List<GraphGroup> Groups { get; } = [];

    public GraphViewport Viewport { get; set; } = new();

    public JsonObject ToJson()
    {
        var nodes = new JsonArray();
        foreach (var node in Nodes)
        {
            nodes.Add(node.ToJson());
        }

        var edges = new JsonArray();
        foreach (var edge in Edges)
        {
            edges.Add(edge.ToJson());
        }

        var graph = new JsonObject
        {
            [GraphFields.Entry] = Entry,
            [GraphFields.Nodes] = nodes,
            [GraphFields.Edges] = edges,
        };

        if (Groups.Count > 0)
        {
            var groups = new JsonArray();
            foreach (var group in Groups)
            {
                groups.Add(group.ToJson());
            }

            graph[GraphFields.Groups] = groups;
        }

        graph[GraphFields.Viewport] = Viewport.ToJson();
        return graph;
    }

    public static MacroGraph FromJson(JsonObject? node)
    {
        var graph = new MacroGraph
        {
            Entry = Text(node?[GraphFields.Entry]),
            Viewport = GraphViewport.FromJson(node?[GraphFields.Viewport] as JsonObject),
        };

        if (node?[GraphFields.Nodes] is JsonArray nodes)
        {
            foreach (var child in nodes.OfType<JsonObject>())
            {
                graph.Nodes.Add(GraphNode.FromJson(child));
            }
        }

        if (node?[GraphFields.Edges] is JsonArray edges)
        {
            foreach (var child in edges.OfType<JsonObject>())
            {
                graph.Edges.Add(GraphEdge.FromJson(child));
            }
        }

        if (node?[GraphFields.Groups] is JsonArray groups)
        {
            foreach (var child in groups.OfType<JsonObject>())
            {
                graph.Groups.Add(GraphGroup.FromJson(child));
            }
        }

        return graph;
    }

    internal static string Text(JsonNode? node)
        => node is JsonValue value && value.TryGetValue<string>(out var text) ? text : string.Empty;

    internal static double Number(JsonNode? node, double fallback)
        => node is JsonValue value && value.TryGetValue<double>(out var number) ? number : fallback;
}

/// <summary>One action in the graph, its parameters and any control-flow subgraphs it owns.</summary>
public sealed class GraphNode
{
    public string Id { get; set; } = string.Empty;

    public string Type { get; set; } = string.Empty;

    public string Title { get; set; } = string.Empty;

    public double X { get; set; }

    public double Y { get; set; }

    public JsonObject Parameters { get; set; } = new();

    public JsonObject Meta { get; set; } = new();

    /// <summary>
    /// Parameters that carry an input pin although the action does not give them one by default.
    /// A data edge into a parameter is itself a pin; a name kept here for a parameter that also
    /// has an edge is harmless, and keeps the pin when the edge is taken away.
    /// </summary>
    public List<string> Pins { get; } = [];

    /// <summary>Child graphs keyed by the action's child list name (then, else, body, cases).</summary>
    public Dictionary<string, MacroGraph> Lists { get; } = [];

    public JsonObject ToJson()
    {
        var node = new JsonObject
        {
            [GraphFields.Id] = Id,
            [GraphFields.Type] = Type,
            [GraphFields.X] = X,
            [GraphFields.Y] = Y,
        };

        if (Title.Length > 0)
        {
            node[GraphFields.Title] = Title;
        }

        if (Parameters.Count > 0)
        {
            node[GraphFields.Params] = Parameters.DeepClone();
        }

        if (Meta.Count > 0)
        {
            node[GraphFields.Meta] = Meta.DeepClone();
        }

        if (Pins.Count > 0)
        {
            var pins = new JsonArray();
            foreach (var name in Pins)
            {
                pins.Add(JsonValue.Create(name));
            }

            node[GraphFields.Pins] = pins;
        }

        if (Lists.Count > 0)
        {
            var lists = new JsonObject();
            foreach (var (name, graph) in Lists)
            {
                lists[name] = graph.ToJson();
            }

            node[GraphFields.Lists] = lists;
        }

        return node;
    }

    public static GraphNode FromJson(JsonObject node)
    {
        var result = new GraphNode
        {
            Id = MacroGraph.Text(node[GraphFields.Id]),
            Type = MacroGraph.Text(node[GraphFields.Type]),
            Title = MacroGraph.Text(node[GraphFields.Title]),
            X = MacroGraph.Number(node[GraphFields.X], 0),
            Y = MacroGraph.Number(node[GraphFields.Y], 0),
            Parameters = node[GraphFields.Params] is JsonObject parameters
                ? (JsonObject)parameters.DeepClone()
                : new JsonObject(),
            Meta = node[GraphFields.Meta] is JsonObject meta
                ? (JsonObject)meta.DeepClone()
                : new JsonObject(),
        };

        if (node[GraphFields.Pins] is JsonArray pins)
        {
            foreach (var pin in pins.OfType<JsonValue>())
            {
                if (pin.TryGetValue<string>(out var name) && name.Length > 0)
                {
                    result.Pins.Add(name);
                }
            }
        }

        if (node[GraphFields.Lists] is JsonObject lists)
        {
            foreach (var (name, child) in lists)
            {
                if (child is JsonObject childGraph)
                {
                    result.Lists[name] = MacroGraph.FromJson(childGraph);
                }
            }
        }

        return result;
    }
}

/// <summary>One directed connection between two node ports.</summary>
public sealed class GraphEdge
{
    public string Id { get; set; } = string.Empty;

    public string Kind { get; set; } = GraphFields.Exec;

    public GraphPortRef From { get; set; } = new();

    public GraphPortRef To { get; set; } = new();

    public JsonObject ToJson()
        => new()
        {
            [GraphFields.Id] = Id,
            [GraphFields.Kind] = Kind,
            [GraphFields.From] = From.ToJson(),
            [GraphFields.To] = To.ToJson(),
        };

    public static GraphEdge FromJson(JsonObject node)
        => new()
        {
            Id = MacroGraph.Text(node[GraphFields.Id]),
            Kind = MacroGraph.Text(node[GraphFields.Kind]) is { Length: > 0 } kind
                ? kind
                : GraphFields.Exec,
            From = GraphPortRef.FromJson(node[GraphFields.From] as JsonObject),
            To = GraphPortRef.FromJson(node[GraphFields.To] as JsonObject),
        };
}

/// <summary>The node and port an edge starts at or ends on.</summary>
public sealed class GraphPortRef
{
    public string Node { get; set; } = string.Empty;

    public string Port { get; set; } = string.Empty;

    public JsonObject ToJson()
        => new()
        {
            [GraphFields.Node] = Node,
            [GraphFields.Port] = Port,
        };

    public static GraphPortRef FromJson(JsonObject? node)
        => new()
        {
            Node = MacroGraph.Text(node?[GraphFields.Node]),
            Port = MacroGraph.Text(node?[GraphFields.Port]),
        };
}

/// <summary>A labeled frame that moves its member nodes together; layout only.</summary>
public sealed class GraphGroup
{
    public string Id { get; set; } = string.Empty;

    public string Label { get; set; } = string.Empty;

    public double X { get; set; }

    public double Y { get; set; }

    public double Width { get; set; }

    public double Height { get; set; }

    public JsonObject ToJson()
        => new()
        {
            [GraphFields.Id] = Id,
            [GraphFields.Label] = Label,
            [GraphFields.X] = X,
            [GraphFields.Y] = Y,
            [GraphFields.Width] = Width,
            [GraphFields.Height] = Height,
        };

    public static GraphGroup FromJson(JsonObject node)
        => new()
        {
            Id = MacroGraph.Text(node[GraphFields.Id]),
            Label = MacroGraph.Text(node[GraphFields.Label]),
            X = MacroGraph.Number(node[GraphFields.X], 0),
            Y = MacroGraph.Number(node[GraphFields.Y], 0),
            Width = MacroGraph.Number(node[GraphFields.Width], 0),
            Height = MacroGraph.Number(node[GraphFields.Height], 0),
        };
}

/// <summary>Pan and zoom of the editing canvas; part of the document so a layout survives reopen.</summary>
public sealed class GraphViewport
{
    public double Tx { get; set; }

    public double Ty { get; set; }

    public double Zoom { get; set; } = 1;

    public JsonObject ToJson()
        => new()
        {
            [GraphFields.Tx] = Tx,
            [GraphFields.Ty] = Ty,
            [GraphFields.Zoom] = Zoom,
        };

    public static GraphViewport FromJson(JsonObject? node)
        => new()
        {
            Tx = MacroGraph.Number(node?[GraphFields.Tx], 0),
            Ty = MacroGraph.Number(node?[GraphFields.Ty], 0),
            Zoom = MacroGraph.Number(node?[GraphFields.Zoom], 1),
        };
}
