using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Core.Execution;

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
    public const string UnknownChildList = nameof(UnknownChildList);
    public const string ChildActionNotAllowed = nameof(ChildActionNotAllowed);
    public const string EdgeEndpointMissing = nameof(EdgeEndpointMissing);
    public const string ExecPort = nameof(ExecPort);
    public const string DataPort = nameof(DataPort);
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
        Walk(graph, "graph", problems);
        return problems;
    }

    private static void Walk(MacroGraph graph, string path, List<GraphProblem> problems)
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

            CheckEdge(edge, byId, problems);
        }

        var hasIncoming = graph.Edges
            .Where(edge => edge.Kind == GraphFields.Exec)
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

            CheckNode(node, dataTargets, path, problems);
        }

        DetectCycle(graph, byId, problems, path);
    }

    private static void CheckNode(
        GraphNode node,
        HashSet<string> dataTargets,
        string path,
        List<GraphProblem> problems)
    {
        var action = ActionSemanticsCatalog.Find(node.Type);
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

        foreach (var parameter in action.Parameters)
        {
            if (!parameter.Required || parameter.Conditional)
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

            Walk(child, path + "/" + node.Id + "/" + name, problems);
        }
    }

    private static void CheckEdge(
        GraphEdge edge,
        Dictionary<string, GraphNode> byId,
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
            case GraphFields.Data:
                CheckDataEdge(edge, byId, problems);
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

        var source = ActionSemanticsCatalog.Find(byId[edge.From.Node].Type);
        var target = ActionSemanticsCatalog.Find(byId[edge.To.Node].Type);
        var resultKey = edge.From.Port["result:".Length..];
        var parameterName = edge.To.Port["param:".Length..];

        if (source?.Return(resultKey) is null || target?.Parameter(parameterName) is null)
        {
            problems.Add(new GraphProblem
            {
                Code = GraphProblemCode.DataPort,
                EdgeId = edge.Id,
                Detail = edge.From.Port + " -> " + edge.To.Port,
            });
        }
    }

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
        foreach (var edge in graph.Edges)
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
