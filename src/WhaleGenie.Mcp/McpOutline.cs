using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

/// <summary>
/// What a client is told about a macro without being handed the whole thing: where its graph
/// starts, one line per node and one per edge, and the arguments and results a call would have to
/// know. Both the tools and the resources read it from here, so an answer and a resource cannot
/// drift apart.
/// </summary>
internal static class McpOutline
{
    /// <summary>The graph of a macro as a client reads it: the nodes, the edges and the entry.</summary>
    public static object Of(MacroItem macro) => new
    {
        entry = macro.Graph.Entry,
        nodes = macro.Graph.Nodes.Select(node => (object)new
        {
            id = node.Id,
            type = node.Type,
            title = node.Title,
            lists = node.Lists.Keys.ToList(),
        }).ToList(),
        edges = macro.Graph.Edges.Select(edge => (object)new
        {
            id = edge.Id,
            kind = edge.Kind,
            from = new { node = edge.From.Node, port = edge.From.Port },
            to = new { node = edge.To.Node, port = edge.To.Port },
        }).ToList(),
        subMacros = macro.SubMacros.Select(sub => (object)new
        {
            name = sub.Name,
            nodes = sub.Graph.Nodes.Count,
        }).ToList(),
    };

    /// <summary>
    /// One macro in a list: what it is called, how large its graph is, and what a call to it would
    /// have to know. The names are here rather than behind another call because picking which
    /// macro to call is exactly when a client needs them.
    /// </summary>
    public static object Summary(MacroItem macro)
        => new
        {
            name = macro.Name,
            nodes = macro.Graph.Nodes.Count,
            edges = macro.Graph.Edges.Count,
            subMacros = macro.SubMacros.Count,
            arguments = Arguments(macro),
            returns = Results(macro),
        };

    /// <summary>One macro in the project index: what a client needs to choose one and call it.</summary>
    public static Dictionary<string, object?> Entry(MacroItem macro, string uri, int triggers)
        => new(StringComparer.Ordinal)
        {
            ["name"] = macro.Name,
            ["nodes"] = macro.Graph.Nodes.Count,
            ["subMacros"] = macro.SubMacros.Count,
            ["triggers"] = triggers,
            ["arguments"] = Arguments(macro),
            ["results"] = Results(macro),
            ["uri"] = uri,
        };

    public static List<object> Arguments(MacroItem macro)
        => [.. CallableSignature.Arguments(macro.Callable).Select(argument => (object)new
        {
            name = argument.Name,
            type = argument.Type.ToString(),
            required = argument.Required,
        })];

    public static List<object> Results(MacroItem macro)
        => [.. CallableSignature.Results(macro.Callable)
            .Select(result => (object)new { name = result.Name, type = result.Type.ToString() })];
}
