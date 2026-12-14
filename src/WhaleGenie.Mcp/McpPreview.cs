using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

/// <summary>One node of a macro, and where it sits: <c>graph</c>, <c>graph/if1/then</c>, <c>sub:名字</c>.</summary>
public sealed record McpNodeRef(string Id, string Type, string Path);

/// <summary>A node that stays but says something else: which fields differ and which pins it gains or loses.</summary>
public sealed record McpNodeChange(
    McpNodeRef Node,
    IReadOnlyList<string> Parameters,
    IReadOnlyList<string> PinsAdded,
    IReadOnlyList<string> PinsRemoved);

public sealed record McpMacroChange(
    string Name,
    string Change,
    int Nodes,
    int NodesBefore,
    IReadOnlyList<McpNodeRef> AddedNodes,
    IReadOnlyList<McpNodeRef> RemovedNodes,
    IReadOnlyList<McpNodeRef> MovedNodes,
    IReadOnlyList<McpNodeChange> ChangedNodes);

public sealed record McpGlobalChange(string Name, string Change);

public sealed record McpPreviewTotals(int Added, int Changed, int Removed, int Unchanged);

public sealed record McpPreviewResult(
    IReadOnlyList<McpMacroChange> Macros,
    IReadOnlyList<McpGlobalChange> Globals,
    McpPreviewTotals Totals);

/// <summary>
/// What applying a draft would change, macro by macro and node by node. A node is named by the id
/// the file keeps, so the answer points at what a patch would address.
/// </summary>
public static class McpPreview
{
    public static McpPreviewResult Of(McpDraft draft)
        => Of(draft.Basis.Macros, draft.MacroSnapshot(), draft.Basis.Globals, draft.Globals);

    public static McpPreviewResult Of(IReadOnlyList<MacroItem> beforeMacros,
        IReadOnlyList<MacroItem> afterMacros, IReadOnlyList<VariableDefinition> beforeGlobals,
        IReadOnlyList<VariableDefinition> afterGlobals)
    {
        var before = beforeMacros.ToDictionary(macro => macro.Name.Trim(),
            StringComparer.OrdinalIgnoreCase);
        var after = afterMacros.ToDictionary(macro => macro.Name.Trim(),
            StringComparer.OrdinalIgnoreCase);

        var macros = new List<McpMacroChange>();
        var added = 0;
        var changed = 0;
        var removed = 0;

        foreach (var (name, macro) in after.OrderBy(pair => pair.Key, StringComparer.OrdinalIgnoreCase))
        {
            if (!before.TryGetValue(name, out var was))
            {
                added++;
                macros.Add(new McpMacroChange(name, "added", Count(macro), 0, [], [], [], []));
                continue;
            }

            if (Same(was, macro))
            {
                continue;
            }

            changed++;
            macros.Add(Compare(name, was, macro));
        }

        foreach (var (name, macro) in before.OrderBy(pair => pair.Key, StringComparer.OrdinalIgnoreCase))
        {
            if (after.ContainsKey(name))
            {
                continue;
            }

            removed++;
            macros.Add(new McpMacroChange(name, "removed", 0, Count(macro), [], [], [], []));
        }

        return new McpPreviewResult(
            macros,
            Globals(beforeGlobals, afterGlobals),
            new McpPreviewTotals(added, changed, removed, after.Count - added - changed));
    }

    private static bool Same(MacroItem was, MacroItem now)
        => string.Equals(was.ToJson().ToJsonString(), now.ToJson().ToJsonString(), StringComparison.Ordinal);

    private static McpMacroChange Compare(string name, MacroItem was, MacroItem now)
    {
        var before = Nodes(was);
        var after = Nodes(now);

        var added = after.Keys.Where(id => !before.ContainsKey(id))
            .OrderBy(id => after[id].Path, StringComparer.Ordinal)
            .Select(id => new McpNodeRef(id, after[id].Type, after[id].Path)).ToList();
        var removed = before.Keys.Where(id => !after.ContainsKey(id))
            .OrderBy(id => before[id].Path, StringComparer.Ordinal)
            .Select(id => new McpNodeRef(id, before[id].Type, before[id].Path)).ToList();

        var moved = new List<McpNodeRef>();
        var changed = new List<McpNodeChange>();
        foreach (var id in after.Keys.Where(before.ContainsKey).OrderBy(id => after[id].Path,
                     StringComparer.Ordinal))
        {
            var node = after[id];
            var earlier = before[id];
            if (string.Equals(node.Json, earlier.Json, StringComparison.Ordinal))
            {
                // The same node in a different place is a move, not a change: saying it changed
                // would send the client looking for a parameter that is exactly as it was.
                if (!string.Equals(node.Path, earlier.Path, StringComparison.Ordinal))
                {
                    moved.Add(new McpNodeRef(id, node.Type, node.Path));
                }

                continue;
            }

            changed.Add(new McpNodeChange(new McpNodeRef(id, node.Type, node.Path),
                Differing(earlier.Json, node.Json),
                PinsOf(node.Json).Except(PinsOf(earlier.Json), StringComparer.Ordinal).ToList(),
                PinsOf(earlier.Json).Except(PinsOf(node.Json), StringComparer.Ordinal).ToList()));
        }

        return new McpMacroChange(name, "changed", after.Count, before.Count, added, removed, moved, changed);
    }

    private static int Count(MacroItem macro) => Nodes(macro).Count;

    private static Dictionary<string, (string Type, string Path, string Json)> Nodes(MacroItem macro)
    {
        var nodes = new Dictionary<string, (string, string, string)>(StringComparer.OrdinalIgnoreCase);
        Walk(macro.Body, "graph", nodes);
        foreach (var sub in macro.SubMacros)
        {
            Walk(sub.Body, "sub:" + sub.Name.Trim(), nodes);
        }

        return nodes;
    }

    private static void Walk(MacroGraph graph, string scope,
        Dictionary<string, (string Type, string Path, string Json)> into)
    {
        foreach (var node in graph.Nodes)
        {
            if (node.Id.Length > 0)
            {
                into[node.Id] = (node.Type, scope, Meaning(node));
            }

            foreach (var (name, child) in node.Lists)
            {
                Walk(child, scope + "/" + node.Id + "/" + name, into);
            }
        }
    }

    /// <summary>
    /// What a node says: its parameters and its own fields. Where it sits on the canvas and the
    /// child graphs it carries are not part of it — a child graph is compared node by node.
    /// </summary>
    private static string Meaning(GraphNode node)
    {
        var json = node.ToJson();
        json.Remove(GraphFields.X);
        json.Remove(GraphFields.Y);
        json.Remove(GraphFields.Lists);
        return json.ToJsonString();
    }

    /// <summary>The pins a node's own words give it, in the order it lists them.</summary>
    private static IReadOnlyList<string> PinsOf(string json)
        => JsonNode.Parse(json) is JsonObject node && node[GraphFields.Pins] is JsonArray pins
            ? pins.OfType<JsonValue>()
                .Select(pin => pin.TryGetValue<string>(out var name) ? name : string.Empty)
                .Where(name => name.Length > 0)
                .ToList()
            : [];

    private static IReadOnlyList<string> Differing(string was, string now)
    {
        if (JsonNode.Parse(was) is not JsonObject before || JsonNode.Parse(now) is not JsonObject after)
        {
            return [];
        }

        var names = new List<string>();
        var wasParams = before["params"] as JsonObject ?? [];
        var nowParams = after["params"] as JsonObject ?? [];
        foreach (var name in nowParams.Select(pair => pair.Key)
                     .Union(wasParams.Select(pair => pair.Key), StringComparer.Ordinal)
                     .OrderBy(name => name, StringComparer.Ordinal))
        {
            if (!string.Equals(wasParams[name]?.ToJsonString(), nowParams[name]?.ToJsonString(),
                    StringComparison.Ordinal))
            {
                names.Add(name);
            }
        }

        foreach (var name in after.Select(pair => pair.Key)
                     .Union(before.Select(pair => pair.Key), StringComparer.Ordinal)
                     .Where(name => name is not ("id" or "params"))
                     .OrderBy(name => name, StringComparer.Ordinal))
        {
            if (!string.Equals(before[name]?.ToJsonString(), after[name]?.ToJsonString(),
                    StringComparison.Ordinal))
            {
                names.Add(name);
            }
        }

        return names;
    }

    private static IReadOnlyList<McpGlobalChange> Globals(
        IReadOnlyList<VariableDefinition> was, IReadOnlyList<VariableDefinition> now)
    {
        var before = was.ToDictionary(variable => variable.Name, StringComparer.OrdinalIgnoreCase);
        var after = now.ToDictionary(variable => variable.Name, StringComparer.OrdinalIgnoreCase);
        var changes = new List<McpGlobalChange>();

        foreach (var (name, variable) in after.OrderBy(pair => pair.Key, StringComparer.OrdinalIgnoreCase))
        {
            if (!before.TryGetValue(name, out var had))
            {
                changes.Add(new McpGlobalChange(name, "added"));
            }
            else if (!SameDefinition(had, variable))
            {
                changes.Add(new McpGlobalChange(name, "changed"));
            }
        }

        changes.AddRange(before.Keys.Where(name => !after.ContainsKey(name))
            .OrderBy(name => name, StringComparer.OrdinalIgnoreCase)
            .Select(name => new McpGlobalChange(name, "removed")));

        return changes;
    }

    private static bool SameDefinition(VariableDefinition was, VariableDefinition now)
        => was.Type == now.Type
            && Equals(was.Default, now.Default)
            && string.Equals(was.Description, now.Description, StringComparison.Ordinal)
            && was.Scope == now.Scope
            && was.PersistValue == now.PersistValue;
}
