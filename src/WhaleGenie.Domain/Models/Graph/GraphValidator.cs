using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;

namespace WhaleGenie.Models;

/// <summary>One reason a graph may not be saved or run.</summary>
public sealed class GraphProblem
{
    public required string Code { get; init; }

    public string NodeId { get; init; } = string.Empty;

    public string EdgeId { get; init; } = string.Empty;

    public string Detail { get; init; } = string.Empty;
}

/// <summary>The names a graph problem is known by; a save and a run gate agree on them.</summary>
public static class GraphProblemCode
{
    public const string EntryMissing = nameof(EntryMissing);
    public const string EntryNotInGraph = nameof(EntryNotInGraph);
    public const string EntryHasIncoming = nameof(EntryHasIncoming);
    public const string DuplicateNodeId = nameof(DuplicateNodeId);
    public const string DuplicateEdgeId = nameof(DuplicateEdgeId);
    public const string UnknownAction = nameof(UnknownAction);
    public const string MissingParameter = nameof(MissingParameter);
    public const string BadOption = nameof(BadOption);
    public const string BadNumber = nameof(BadNumber);
    public const string UnknownChildList = nameof(UnknownChildList);
    public const string ChildActionNotAllowed = nameof(ChildActionNotAllowed);
    public const string HiddenAction = nameof(HiddenAction);
    public const string EdgeEndpointMissing = nameof(EdgeEndpointMissing);
    public const string ExecPort = nameof(ExecPort);
    public const string ErrorPort = nameof(ErrorPort);
    public const string ExecOutMultiple = nameof(ExecOutMultiple);
    public const string ErrorEdgeMultiple = nameof(ErrorEdgeMultiple);
    public const string DataPort = nameof(DataPort);
    public const string DataSourceOrder = nameof(DataSourceOrder);
    public const string DataSourceUnnamed = nameof(DataSourceUnnamed);
    public const string DataTypeMismatch = nameof(DataTypeMismatch);
    public const string DataPortMultiple = nameof(DataPortMultiple);
    public const string DataEdgeIntoNonPort = nameof(DataEdgeIntoNonPort);
    public const string PinNotLinkable = nameof(PinNotLinkable);
    public const string UnknownEdgeKind = nameof(UnknownEdgeKind);
    public const string NoIncomingExec = nameof(NoIncomingExec);
    public const string Cycle = nameof(Cycle);
}

/// <summary>
/// The runtime defensive check for a macro graph. It does not decide whether a graph is nice to
/// edit; it decides whether executing it is safe. Every subgraph is checked with the same rules.
/// </summary>
public static class GraphValidator
{
    public static IReadOnlyList<GraphProblem> Validate(MacroGraph graph)
    {
        var problems = new List<GraphProblem>();
        Walk(graph, "graph", problems, []);
        return problems;
    }

    private static void Walk(MacroGraph graph, string path, List<GraphProblem> problems,
        IReadOnlyList<string> named)
    {
        var byId = new Dictionary<string, GraphNode>(StringComparer.Ordinal);

        foreach (var node in graph.Nodes)
        {
            if (!byId.TryAdd(node.Id, node))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.DuplicateNodeId,
                    NodeId = node.Id,
                    Detail = path,
                });
            }
        }

        if (string.IsNullOrWhiteSpace(graph.Entry))
        {
            problems.Add(new GraphProblem { Code = GraphProblemCode.EntryMissing, Detail = path });
        }
        else if (!byId.ContainsKey(graph.Entry))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.EntryNotInGraph,
                NodeId = graph.Entry,
                Detail = path,
            });
        }

        var edgeIds = new HashSet<string>(StringComparer.Ordinal);
        var fedParameters = new HashSet<string>(StringComparer.Ordinal);
        var execSources = new HashSet<string>(StringComparer.Ordinal);
        var errorSources = new HashSet<string>(StringComparer.Ordinal);
        foreach (var edge in graph.Edges)
        {
            if (!edgeIds.Add(edge.Id))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.DuplicateEdgeId,
                    EdgeId = edge.Id,
                    Detail = path,
                });
            }

            // A parameter has one source: a second link into it would leave which value arrives to
            // chance.
            if (edge.Kind == GraphFields.Data && !fedParameters.Add(edge.To.Node + "\0" + edge.To.Port))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.DataPortMultiple,
                    EdgeId = edge.Id,
                    Detail = edge.To.Node + " -> " + edge.To.Port,
                });
            }

            // The run has one token: a second normal edge or a second error edge would leave the
            // token with a choice the engine cannot make.
            if (edge.Kind == GraphFields.Exec && !execSources.Add(edge.From.Node))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.ExecOutMultiple,
                    EdgeId = edge.Id,
                    Detail = edge.From.Node,
                });
            }

            if (edge.Kind == GraphFields.Error && !errorSources.Add(edge.From.Node))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.ErrorEdgeMultiple,
                    EdgeId = edge.Id,
                    Detail = edge.From.Node,
                });
            }

            CheckEdge(edge, byId, graph, problems);
        }

        var hasIncoming = graph.Edges
            .Where(edge => edge.Kind is GraphFields.Exec or GraphFields.Error)
            .Select(edge => edge.To.Node)
            .ToHashSet(StringComparer.Ordinal);

        if (!string.IsNullOrWhiteSpace(graph.Entry) && hasIncoming.Contains(graph.Entry))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.EntryHasIncoming,
                NodeId = graph.Entry,
                Detail = path,
            });
        }

        var dataTargets = graph.Edges
            .Where(edge => edge.Kind == GraphFields.Data)
            .Select(edge => edge.To.Node + "\0" + edge.To.Port)
            .ToHashSet(StringComparer.Ordinal);

        foreach (var (id, node) in byId)
        {
            if (id != graph.Entry && !hasIncoming.Contains(id))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.NoIncomingExec,
                    NodeId = id,
                    Detail = path,
                });
            }

            CheckNode(node, dataTargets, path, problems, named);
        }

        DetectCycle(graph, byId, problems, path);
    }

    private static void CheckNode(
        GraphNode node,
        HashSet<string> dataTargets,
        string path,
        List<GraphProblem> problems,
        IReadOnlyList<string> named)
    {
        var action = ActionSemanticsCatalog.Find(node.Type);
        var definition = ActionCatalog.Find(node.Type);
        if (action is null)
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.UnknownAction,
                NodeId = node.Id,
                Detail = node.Type,
            });
            return;
        }

        // A hidden action stands only where a child list names it; the grouping container the editor
        // writes is the one exception. A list that names its children already says so through
        // ChildActionNotAllowed, so this is for the lists that name none and for the graph itself.
        if (action.Hidden && named.Count == 0 && action.Key != StepPlacement.SequenceKey)
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.HiddenAction,
                NodeId = node.Id,
                Detail = node.Type,
            });
        }

        // A pin the node turned on has to be on a parameter some result of the catalogue could feed.
        foreach (var name in node.Pins)
        {
            var parameter = action.Parameter(name);
            if (parameter is null || definition is null
                || !definition.Ports.Contains(name, StringComparer.Ordinal))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.PinNotLinkable,
                    NodeId = node.Id,
                    Detail = name,
                });
            }
        }

        foreach (var parameter in action.Parameters)
        {
            if (!parameter.Required || !GraphApplicability.Applies(parameter, node) || !MustBeSupplied(parameter))
            {
                continue;
            }

            var supplied = node.Parameters.ContainsKey(parameter.Name)
                || dataTargets.Contains(node.Id + "\0param:" + parameter.Name);
            if (!supplied)
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.MissingParameter,
                    NodeId = node.Id,
                    Detail = parameter.Name,
                });
            }
        }

        GraphValueChecks.Check(node, action, problems);

        var listParameters = action.Parameters
            .Where(parameter => parameter.Shape == ActionValueShape.Steps)
            .ToDictionary(parameter => parameter.Name, StringComparer.Ordinal);

        foreach (var (name, child) in node.Lists)
        {
            if (!listParameters.TryGetValue(name, out var listParameter))
            {
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.UnknownChildList,
                    NodeId = node.Id,
                    Detail = name,
                });
            }
            else if (listParameter.ChildKeys.Count > 0)
            {
                foreach (var childNode in child.Nodes)
                {
                    if (!listParameter.ChildKeys.Contains(childNode.Type, StringComparer.Ordinal))
                    {
                        problems.Add(new GraphProblem
                        {
                            Code = GraphProblemCode.ChildActionNotAllowed,
                            NodeId = childNode.Id,
                            Detail = name + ":" + childNode.Type,
                        });
                    }
                }
            }

            var childKeys = listParameter?.ChildKeys ?? Array.Empty<string>();
            Walk(child, path + "/" + node.Id + "/" + name, problems, childKeys);
        }
    }

    /// <summary>
    /// Whether a node has to write the parameter down for the graph to run. A parameter the
    /// catalogue answers for it — it starts with a default, or an empty cell means something — runs
    /// on that answer, so leaving it out is no gap: this is the engine's own rule in
    /// ActionParameterSemantics.MissingValue. A row table is still asked for, since a table nobody
    /// filled is a step with nothing to look for; a switch and a list of steps are never asked for.
    /// The browser's graph-validation.ts decides the same way from the same catalogue.
    /// </summary>
    private static bool MustBeSupplied(ActionParameterSemantics parameter)
        => parameter.DefaultValue.Length == 0
            && parameter.EmptyMeans is null
            && parameter.Shape is not (ActionValueShape.Bool or ActionValueShape.Steps);

    private static void CheckEdge(
        GraphEdge edge,
        Dictionary<string, GraphNode> byId,
        MacroGraph graph,
        List<GraphProblem> problems)
    {
        if (!byId.ContainsKey(edge.From.Node) || !byId.ContainsKey(edge.To.Node))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.EdgeEndpointMissing,
                EdgeId = edge.Id,
                Detail = edge.From.Node + " -> " + edge.To.Node,
            });
            return;
        }

        switch (edge.Kind)
        {
            case GraphFields.Exec:
                if (edge.From.Port != GraphFields.ExecOut || edge.To.Port != GraphFields.ExecIn)
                {
                    problems.Add(new GraphProblem
                    {
                        Code = GraphProblemCode.ExecPort,
                        EdgeId = edge.Id,
                        Detail = edge.From.Port + " -> " + edge.To.Port,
                    });
                }

                break;
            case GraphFields.Error:
                if (edge.From.Port != GraphFields.ErrorOut || edge.To.Port != GraphFields.ExecIn)
                {
                    problems.Add(new GraphProblem
                    {
                        Code = GraphProblemCode.ErrorPort,
                        EdgeId = edge.Id,
                        Detail = edge.From.Port + " -> " + edge.To.Port,
                    });
                }

                break;
            case GraphFields.Data:
                CheckDataEdge(edge, byId, graph, problems);
                break;
            default:
                problems.Add(new GraphProblem
                {
                    Code = GraphProblemCode.UnknownEdgeKind,
                    EdgeId = edge.Id,
                    Detail = edge.Kind,
                });
                break;
        }
    }

    private static void CheckDataEdge(
        GraphEdge edge,
        Dictionary<string, GraphNode> byId,
        MacroGraph graph,
        List<GraphProblem> problems)
    {
        if (!edge.From.Port.StartsWith("result:", StringComparison.Ordinal)
            || !edge.To.Port.StartsWith("param:", StringComparison.Ordinal))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataPort,
                EdgeId = edge.Id,
                Detail = edge.From.Port + " -> " + edge.To.Port,
            });
            return;
        }

        var sourceNode = byId[edge.From.Node];
        var source = ActionSemanticsCatalog.Find(sourceNode.Type);
        var target = ActionSemanticsCatalog.Find(byId[edge.To.Node].Type);
        var resultKey = edge.From.Port["result:".Length..];
        var parameterName = edge.To.Port["param:".Length..];

        var declaredResult = source?.Return(resultKey);
        var declaredParameter = target?.Parameter(parameterName);
        if (declaredResult is null || declaredParameter is null)
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataPort,
                EdgeId = edge.Id,
                Detail = edge.From.Port + " -> " + edge.To.Port,
            });
            return;
        }

        // A data edge does not order anything, so the upstream has to be reached by execution edges
        // first; otherwise the downstream reads a value nothing has written yet.
        if (!RunsBefore(graph, edge.From.Node, edge.To.Node))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataSourceOrder,
                EdgeId = edge.Id,
                Detail = edge.From.Node + " -> " + edge.To.Node,
            });
        }

        // The upstream has to say where the result goes: without a name there is nothing to read,
        // and a silent nothing is how a macro ends up doing the wrong thing without saying so.
        if (!NamesResult(sourceNode, resultKey))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataSourceUnnamed,
                NodeId = sourceNode.Id,
                EdgeId = edge.Id,
                Detail = resultKey,
            });
        }

        var targetAction = ActionCatalog.Find(byId[edge.To.Node].Type);
        if (targetAction is null || !targetAction.Ports.Contains(parameterName, StringComparer.Ordinal))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataEdgeIntoNonPort,
                EdgeId = edge.Id,
                Detail = parameterName,
            });
        }

        if (!GraphPins.TypesFit(declaredResult.Type, declaredParameter))
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataTypeMismatch,
                EdgeId = edge.Id,
                Detail = declaredResult.Type + " -> " + declaredParameter.Shape,
            });
        }
    }

    /// <summary>Whether execution edges lead from one node to the other.</summary>
    private static bool RunsBefore(MacroGraph graph, string from, string to)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal) { from };
        var queue = new Queue<string>();
        queue.Enqueue(from);
        while (queue.Count > 0)
        {
            var current = queue.Dequeue();
            foreach (var edge in graph.Edges)
            {
                if (edge.Kind is not (GraphFields.Exec or GraphFields.Error)
                    || edge.From.Node != current || !seen.Add(edge.To.Node))
                {
                    continue;
                }

                if (edge.To.Node == to)
                {
                    return true;
                }

                queue.Enqueue(edge.To.Node);
            }
        }

        return false;
    }

    /// <summary>Whether the node's own return rows name where that result goes.</summary>
    private static bool NamesResult(GraphNode node, string key)
    {
        if (node.Parameters["returns"] is not JsonArray rows)
        {
            return false;
        }

        foreach (var row in rows.OfType<JsonObject>())
        {
            var rowKey = Text(row[FieldNames.Key]);
            var name = Text(row[FieldNames.Name]);
            if (name is { Length: > 0 }
                && rowKey is not null
                && string.Equals(rowKey, key, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }

    private static string? Text(JsonNode? value)
        => value?.GetValueKind() == JsonValueKind.String ? value.GetValue<string>() : null;

    /// <summary>
    /// A value may flow from a result into a parameter only when their shapes agree; GraphPins
    /// holds the rule, the same one the browser's graph-pins.ts applies.
    /// </summary>
    private static void DetectCycle(
        MacroGraph graph,
        Dictionary<string, GraphNode> byId,
        List<GraphProblem> problems,
        string path)
    {
        var adjacency = byId.Keys.ToDictionary(
            id => id,
            _ => new List<string>(),
            StringComparer.Ordinal);
        // Normal and error edges both move the one token, so either kind can make an order
        // impossible.
        foreach (var edge in graph.Edges.Where(edge => edge.Kind is GraphFields.Exec or GraphFields.Error))
        {
            if (adjacency.TryGetValue(edge.From.Node, out var targets)
                && byId.ContainsKey(edge.To.Node))
            {
                targets.Add(edge.To.Node);
            }
        }

        var state = new Dictionary<string, int>(StringComparer.Ordinal);
        var found = false;
        foreach (var id in byId.Keys)
        {
            if (Visit(id))
            {
                found = true;
                break;
            }
        }

        if (found)
        {
            problems.Add(new GraphProblem { Code = GraphProblemCode.Cycle, Detail = path });
        }

        bool Visit(string id)
        {
            switch (state.GetValueOrDefault(id))
            {
                case 1:
                    return true;
                case 2:
                    return false;
            }

            state[id] = 1;
            foreach (var next in adjacency[id])
            {
                if (Visit(next))
                {
                    return true;
                }
            }

            state[id] = 2;
            return false;
        }
    }
}
