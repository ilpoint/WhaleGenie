using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

/// <summary>What one graph operation changed.</summary>
internal sealed record GraphTouch(string Op, string NodeId = "", string EdgeId = "", string Field = "");

/// <summary>Why a graph patch was refused. Nothing has been written when this comes back.</summary>
internal sealed record GraphRefusal(string Code, string Message, string Hint, bool Retryable, object? Details);

/// <summary>The outcome of a graph patch: the new body, what it touched, or the first refusal.</summary>
internal sealed record GraphPatchOutcome(
    MacroGraph? Graph,
    IReadOnlyList<GraphTouch> Touches,
    GraphRefusal? Refused);

/// <summary>
/// Graph-level edits of a macro body: add or take out a node, change one, connect or disconnect
/// two, move the entry, replace a child list. It exists because resending a whole graph to change
/// one number is how a long macro gets truncated on the way in or edited in the wrong place.
///
/// A patch is one write or none: every operation is applied to a copy, and the first refusal leaves
/// the body exactly as it was, so a wrong third operation cannot leave the first two behind.
/// </summary>
internal static class McpGraphPatches
{
    private const string ExecIn = "exec-in";
    private const string ExecOut = "exec-out";
    private const string Param = "param:";
    private const string Result = "result:";

    /// <summary>Applies every operation to a copy of the graph, or returns the first refusal.</summary>
    public static GraphPatchOutcome Apply(MacroGraph graph, JsonArray operations)
    {
        ArgumentNullException.ThrowIfNull(graph);

        var copy = GraphFile.Read(graph.ToJson());
        var touches = new List<GraphTouch>();
        var index = 0;
        foreach (var item in operations)
        {
            index++;
            if (item is not JsonObject operation)
            {
                return new GraphPatchOutcome(null, touches, Refusal(McpErrors.BadPatch,
                    $"Operation {index} is not an object.",
                    "Each operation is {op, ...} with op one of addNode, removeNode, setNode, addEdge, "
                    + "removeEdge, setEntry or setList.",
                    new { index }));
            }

            if (ApplyOne(copy, operation, touches, index) is { } refusal)
            {
                return new GraphPatchOutcome(null, touches, refusal);
            }
        }

        return new GraphPatchOutcome(copy, touches, null);
    }

    /// <summary>Applies one operation to the graph in place, or says why it does not fit.</summary>
    public static GraphRefusal? ApplyOne(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var op = Text(operation["op"]);
        return op switch
        {
            "addNode" => AddNode(graph, operation, touches, index),
            "removeNode" => RemoveNode(graph, operation, touches, index),
            "setNode" => SetNode(graph, operation, touches, index),
            "addEdge" => AddEdge(graph, operation, touches, index),
            "removeEdge" => RemoveEdge(graph, operation, touches, index),
            "setEntry" => SetEntry(graph, operation, touches, index),
            "setList" => SetList(graph, operation, touches, index),
            _ => Refusal(McpErrors.BadPatch, $"Operation {index} has no known op \"{op}\".",
                "The ops are addNode, removeNode, setNode, addEdge, removeEdge, setEntry and setList.",
                new { index, op }),
        };
    }

    private static GraphRefusal? AddNode(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var type = Text(operation["type"]).Trim();
        if (type.Length == 0 || ActionCatalog.Find(type) is null)
        {
            return Refusal(McpErrors.UnknownAction,
                $"Operation {index} names an action the catalogue does not have: \"{type}\".",
                "Call whalegenie_list_actions for the keys a macro may use.",
                new { index, type });
        }

        var id = Text(operation["id"]).Trim();
        if (id.Length == 0)
        {
            id = NextId("n", graph);
        }
        else if (Taken(graph, id))
        {
            return Refusal(McpErrors.BadPatch, $"Operation {index} reuses the id \"{id}\".",
                "Node and edge ids are unique in one graph; leave id out to get a free one.",
                new { index, id });
        }

        var node = new GraphNode
        {
            Id = id,
            Type = type,
            Title = Text(operation["title"]),
            X = Number(operation["x"], 80 + (graph.Nodes.Count * 220)),
            Y = Number(operation["y"], 80),
        };
        Copy(operation["params"] as JsonObject, node.Parameters);
        Copy(operation["meta"] as JsonObject, node.Meta);
        if (operation["lists"] is JsonObject lists)
        {
            foreach (var (name, child) in lists)
            {
                if (child is JsonObject written)
                {
                    node.Lists[name] = GraphFile.Read(written);
                }
            }
        }

        graph.Nodes.Add(node);
        if (graph.Entry.Length == 0)
        {
            graph.Entry = node.Id;
        }

        touches.Add(new GraphTouch("addNode", node.Id));
        return null;
    }

    private static GraphRefusal? RemoveNode(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var id = Text(operation["id"]);
        if (graph.Nodes.Find(node => node.Id == id) is not { } node)
        {
            return NoSuchNode(index, id);
        }

        graph.Nodes.Remove(node);
        graph.Edges.RemoveAll(edge => edge.From.Node == id || edge.To.Node == id);
        if (graph.Entry == id)
        {
            graph.Entry = graph.Nodes.Count > 0 ? graph.Nodes[0].Id : string.Empty;
        }

        touches.Add(new GraphTouch("removeNode", id));
        return null;
    }

    private static GraphRefusal? SetNode(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var id = Text(operation["id"]);
        if (graph.Nodes.Find(node => node.Id == id) is not { } node)
        {
            return NoSuchNode(index, id);
        }

        if (operation.ContainsKey("title"))
        {
            node.Title = Text(operation["title"]);
        }

        if (operation.ContainsKey("x"))
        {
            node.X = Number(operation["x"], node.X);
        }

        if (operation.ContainsKey("y"))
        {
            node.Y = Number(operation["y"], node.Y);
        }

        // A parameter set to null is taken out; every other one replaces what was there.
        Copy(operation["params"] as JsonObject, node.Parameters);
        Copy(operation["meta"] as JsonObject, node.Meta);
        if (operation.ContainsKey("pins"))
        {
            if (PinNames(node, operation["pins"]) is not { } pins)
            {
                return Refusal(McpErrors.BadPatch,
                    $"Operation {index} turns on an input pin \"{node.Type}\" cannot use.",
                    "pins lists parameters the action declares that some result of the catalogue could feed; "
                    + "whalegenie_get_action lists them.",
                    new { index, node = id });
            }

            node.Pins.Clear();
            node.Pins.AddRange(pins);
        }

        touches.Add(new GraphTouch("setNode", id));
        return null;
    }

    /// <summary>
    /// The pin names an operation gives a node: each one a parameter the action declares that some
    /// result of the catalogue could feed, each once. Null when the operation did not give a list
    /// or one name does not fit.
    /// </summary>
    private static List<string>? PinNames(GraphNode node, JsonNode? written)
    {
        if (written is not JsonArray names)
        {
            return null;
        }

        var action = ActionCatalog.Find(node.Type);
        var pins = new List<string>();
        foreach (var item in names)
        {
            var name = Text(item).Trim();
            if (action?.Parameters.FirstOrDefault(parameter => parameter.Name == name) is not { } parameter
                || !action.Ports.Contains(name, StringComparer.Ordinal))
            {
                return null;
            }

            if (!pins.Contains(name))
            {
                pins.Add(name);
            }
        }

        return pins;
    }

    private static GraphRefusal? AddEdge(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        if (Port(operation["from"]) is not { } from || Port(operation["to"]) is not { } to)
        {
            return Refusal(McpErrors.BadPatch, $"Operation {index} does not say which ports it connects.",
                "addEdge takes from and to as {node, port}: exec-out to exec-in for an execution edge, "
                + "result:<key> to param:<name> for a data edge.",
                new { index });
        }

        if (graph.Nodes.All(node => node.Id != from.Node) || graph.Nodes.All(node => node.Id != to.Node))
        {
            return NoSuchNode(index, graph.Nodes.All(node => node.Id != from.Node) ? from.Node : to.Node);
        }

        var kind = Text(operation["kind"]);
        if (kind.Length == 0)
        {
            kind = from.Port == ExecOut && to.Port == ExecIn ? GraphFields.Exec : GraphFields.Data;
        }

        var fits = kind == GraphFields.Exec
            ? from.Port == ExecOut && to.Port == ExecIn
            : kind == GraphFields.Data && from.Port.StartsWith(Result, StringComparison.Ordinal)
                && to.Port.StartsWith(Param, StringComparison.Ordinal);
        if (!fits)
        {
            return Refusal(McpErrors.BadPatch,
                $"Operation {index} joins ports that do not make a {kind} edge.",
                "An execution edge goes exec-out to exec-in; a data edge goes result:<key> to param:<name>.",
                new { index, kind, from = from.Port, to = to.Port });
        }

        if (graph.Edges.Any(edge => edge.Kind == kind && Same(edge.From, from) && Same(edge.To, to)))
        {
            return Refusal(McpErrors.BadPatch, $"Operation {index} repeats a connection that is already there.",
                "Two edges of one kind cannot join the same two ports.", new { index });
        }

        if (kind == GraphFields.Data && DataRefusal(graph, from, to, index) is { } refused)
        {
            return refused;
        }

        var id = Text(operation["id"]).Trim();
        if (id.Length == 0)
        {
            id = NextId("e", graph);
        }
        else if (Taken(graph, id))
        {
            return Refusal(McpErrors.BadPatch, $"Operation {index} reuses the id \"{id}\".",
                "Node and edge ids are unique in one graph; leave id out to get a free one.",
                new { index, id });
        }

        graph.Edges.Add(new GraphEdge { Id = id, Kind = kind, From = from, To = to });
        touches.Add(new GraphTouch("addEdge", EdgeId: id));
        return null;
    }

    /// <summary>
    /// Why a data edge does not fit, or null when it does: both ports are ones the actions declare,
    /// the result's value fits the parameter, and no other edge feeds that parameter already. These
    /// are the rules the canvas applies when a wire is let go over a card.
    /// </summary>
    private static GraphRefusal? DataRefusal(MacroGraph graph, GraphPortRef from, GraphPortRef to, int index)
    {
        var source = graph.Nodes.Find(node => node.Id == from.Node)!;
        var target = graph.Nodes.Find(node => node.Id == to.Node)!;
        var result = ActionSemanticsCatalog.Find(source.Type)?.Return(from.Port[Result.Length..]);
        var targetAction = ActionCatalog.Find(target.Type);
        var parameter = targetAction?.Parameters.FirstOrDefault(candidate => candidate.Name == to.Port[Param.Length..]);
        if (result is null || parameter is null)
        {
            return Refusal(McpErrors.BadPatch,
                $"Operation {index} joins ports the actions do not declare: {from.Port} -> {to.Port}.",
                "A data edge goes from a result the source action returns to a parameter the target action "
                + "declares; whalegenie_get_action lists both.",
                new { index, from = from.Port, to = to.Port });
        }

        if (targetAction is null || !targetAction.Ports.Contains(parameter.Name, StringComparer.Ordinal))
        {
            return Refusal(McpErrors.BadPatch,
                $"Operation {index} feeds {to.Port} of \"{to.Node}\", which the action does not declare as a port.",
                "A data edge must point at one of the target action's declared ports; whalegenie_get_action lists them.",
                new { index, from = from.Port, to = to.Port });
        }

        if (!GraphPins.TypesFit(result.Type, parameter.Semantics))
        {
            return Refusal(McpErrors.BadPatch,
                $"Operation {index} carries a {result.Type} to a parameter that takes {parameter.Semantics.Shape}: "
                + $"{from.Port} -> {to.Port}.",
                "A value fits a parameter of its own shape, a text fits a choice and the other way round, and "
                + "a record fits a point, a rectangle, a window rule or a region.",
                new { index, result = result.Type.ToString(), parameter = parameter.Semantics.Shape.ToString() });
        }

        if (graph.Edges.Any(edge => edge.Kind == GraphFields.Data && Same(edge.To, to)))
        {
            return Refusal(McpErrors.BadPatch,
                $"Operation {index} feeds {to.Port} of \"{to.Node}\", which another edge already feeds.",
                "A parameter has one source: remove the edge that feeds it, or change that edge.",
                new { index, node = to.Node, port = to.Port });
        }

        return null;
    }

    private static GraphRefusal? RemoveEdge(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var id = Text(operation["id"]);
        if (graph.Edges.Find(edge => edge.Id == id) is not { } edge)
        {
            return Refusal(McpErrors.BadPatch, $"Operation {index} names an edge the graph does not have: \"{id}\".",
                "Edge ids come from the outline whalegenie_get_macro returns.", new { index, id });
        }

        graph.Edges.Remove(edge);
        touches.Add(new GraphTouch("removeEdge", EdgeId: id));
        return null;
    }

    private static GraphRefusal? SetEntry(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var id = Text(operation["node"]);
        if (graph.Nodes.All(node => node.Id != id))
        {
            return NoSuchNode(index, id);
        }

        graph.Entry = id;
        touches.Add(new GraphTouch("setEntry", id));
        return null;
    }

    private static GraphRefusal? SetList(MacroGraph graph, JsonObject operation,
        List<GraphTouch> touches, int index)
    {
        var id = Text(operation["node"]);
        if (graph.Nodes.Find(node => node.Id == id) is not { } node)
        {
            return NoSuchNode(index, id);
        }

        var list = Text(operation["list"]);
        var declared = ActionCatalog.Find(node.Type)?.Parameters
            .Any(parameter => parameter.Kind == ActionParameterKind.Steps
                && parameter.Name == list) == true;
        if (!declared)
        {
            return Refusal(McpErrors.BadPatch,
                $"Operation {index}: \"{node.Type}\" has no child list named \"{list}\".",
                "A child list is one the action declares; whalegenie_get_action says which those are.",
                new { index, node = id, list });
        }

        if (operation["graph"] is not JsonObject written)
        {
            return Refusal(McpErrors.BadPatch, $"Operation {index} does not carry the graph for \"{list}\".",
                "setList takes graph as the child graph object: entry, nodes and edges.",
                new { index, node = id, list });
        }

        node.Lists[list] = GraphFile.Read(written);
        touches.Add(new GraphTouch("setList", id, Field: list));
        return null;
    }

    private static GraphRefusal NoSuchNode(int index, string id)
        => Refusal(McpErrors.BadPatch, $"Operation {index} names a node the graph does not have: \"{id}\".",
            "Node ids come from the outline whalegenie_get_macro returns.", new { index, id });

    private static GraphRefusal Refusal(string code, string message, string hint, object? details)
        => new(code, message, hint, true, details);

    private static void Copy(JsonObject? source, JsonObject target)
    {
        if (source is null)
        {
            return;
        }

        foreach (var (name, value) in source)
        {
            if (value is null)
            {
                target.Remove(name);
            }
            else
            {
                target[name] = value.DeepClone();
            }
        }
    }

    private static GraphPortRef? Port(JsonNode? node)
        => node is JsonObject port && Text(port["node"]).Length > 0 && Text(port["port"]).Length > 0
            ? new GraphPortRef { Node = Text(port["node"]), Port = Text(port["port"]) }
            : null;

    private static bool Same(GraphPortRef left, GraphPortRef right)
        => left.Node == right.Node && left.Port == right.Port;

    private static bool Taken(MacroGraph graph, string id)
        => graph.Nodes.Any(node => node.Id == id) || graph.Edges.Any(edge => edge.Id == id);

    private static string NextId(string prefix, MacroGraph graph)
    {
        var index = graph.Nodes.Count + graph.Edges.Count + 1;
        while (Taken(graph, prefix + index))
        {
            index++;
        }

        return prefix + index;
    }

    private static string Text(JsonNode? node)
        => node is JsonValue value && value.TryGetValue<string>(out var text) ? text : string.Empty;

    private static double Number(JsonNode? node, double fallback)
        => node is JsonValue value && value.TryGetValue<double>(out var number) ? number : fallback;
}
