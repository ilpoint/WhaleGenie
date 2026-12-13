using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>What one graph run produced: the scheduler's order and the run result it carried out.</summary>
public sealed record GraphRunOutcome(GraphRunResult Graph, RunResult Run);

/// <summary>
/// The production graph adapter. The graph executor orders the top-level nodes and the tree runner
/// then carries them out in that order, so a graph macro runs through the same device actions,
/// host, variables and looks as a tree macro. Validation happens before anything is executed.
/// </summary>
public class MacroGraphRunner
{
    public virtual async Task<GraphRunOutcome> RunAsync(MacroGraph graph, MacroRunner runner,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(graph);
        ArgumentNullException.ThrowIfNull(runner);

        var problems = GraphValidator.Validate(graph);
        if (problems.Count > 0)
        {
            throw new InvalidOperationException(Strings.Format("Run.GraphInvalid",
                problems[0].Code, problems[0].Detail));
        }

        var executable = PatchGraph(MacroGraphConverter.ToExecutable(graph), graph);
        var result = await runner.RunGraphAsync(executable, null, cancellationToken).ConfigureAwait(false);

        return new GraphRunOutcome(result, result.Outcome ?? new RunResult(
            RunStatus.Completed, string.Empty, string.Empty, result.ExecutedNodeIds.Count));
    }

    /// <summary>
    /// Patches every node and every child graph before the walk. A child list is a graph of its own,
    /// so its data edges are resolved against its own steps rather than the parent's executed list.
    /// </summary>
    private static ExecutableGraph PatchGraph(ExecutableGraph executable, MacroGraph source)
    {
        var executed = new List<ExecutableStep>();
        var nodes = new List<ExecutableGraphNode>();
        foreach (var node in executable.Nodes)
        {
            var original = source.Nodes.FirstOrDefault(candidate => candidate.Id == node.Step.Id);
            var step = original is null ? node.Step : Patch(node.Step, source, executed);
            executed.Add(step);

            var lists = new Dictionary<string, ExecutableGraph>(StringComparer.Ordinal);
            foreach (var (name, child) in node.Lists)
            {
                var originalChild = original?.Lists.TryGetValue(name, out var found) == true ? found : null;
                lists[name] = originalChild is null ? child : PatchGraph(child, originalChild);
            }

            nodes.Add(new ExecutableGraphNode { Step = step, Lists = lists });
        }

        return new ExecutableGraph { EntryId = executable.EntryId, Nodes = nodes, Edges = executable.Edges };
    }

    /// <summary>
    /// Points every parameter this step receives through a data edge at the name its upstream step
    /// hands the result back under, and does the same inside each child list the step owns: a list
    /// is a graph of its own, so its edges are patched against its own steps.
    /// </summary>
    internal static ExecutableStep Patch(ExecutableStep step, MacroGraph graph,
        List<ExecutableStep> executed)
    {
        var parameters = step.Parameters.ToList();
        foreach (var edge in graph.Edges.Where(edge => edge.Kind == GraphFields.Data && edge.To.Node == step.Id))
        {
            var source = executed.LastOrDefault(candidate => candidate.Id == edge.From.Node)
                ?? throw new InvalidOperationException(
                    $"data edge {edge.Id} reads {edge.From.Node}, which has not run before {step.Id}.");
            var key = edge.From.Port.StartsWith("result:", StringComparison.Ordinal)
                ? edge.From.Port["result:".Length..]
                : edge.From.Port;
            var name = source.Return(key);
            if (string.IsNullOrEmpty(name))
            {
                throw new InvalidOperationException(
                    $"data edge {edge.Id} reads result '{key}', which {edge.From.Node} does not name.");
            }

            var parameterName = edge.To.Port.StartsWith("param:", StringComparison.Ordinal)
                ? edge.To.Port["param:".Length..]
                : edge.To.Port;
            var index = parameters.FindIndex(parameter => parameter.Name == parameterName);
            var written = Formula.Name(name);
            var parameter = index < 0
                ? new ExecutableParameter { Name = parameterName, Written = written }
                : new ExecutableParameter
                {
                    Name = parameterName,
                    Written = written,
                    Jitter = parameters[index].Jitter,
                    Steps = parameters[index].Steps,
                    Rows = parameters[index].Rows,
                };
            if (index < 0)
            {
                parameters.Add(parameter);
            }
            else
            {
                parameters[index] = parameter;
            }
        }

        var node = graph.Nodes.FirstOrDefault(candidate => candidate.Id == step.Id);
        foreach (var (listName, child) in node?.Lists ?? [])
        {
            var index = parameters.FindIndex(parameter => parameter.Name == listName);
            if (index < 0 || parameters[index].Steps.Count == 0)
            {
                continue;
            }

            var parameter = parameters[index];
            parameters[index] = new ExecutableParameter
            {
                Name = parameter.Name,
                Written = parameter.Written,
                Jitter = parameter.Jitter,
                Rows = parameter.Rows,
                Steps = PatchSteps(parameter.Steps, child),
            };
        }

        return new ExecutableStep
        {
            Type = step.Type,
            Id = step.Id,
            Parameters = parameters,
            Meta = step.Meta,
        };
    }

    private static List<ExecutableStep> PatchSteps(IReadOnlyList<ExecutableStep> steps, MacroGraph graph)
    {
        var executed = new List<ExecutableStep>();
        var patched = new List<ExecutableStep>();
        foreach (var step in steps)
        {
            var next = Patch(step, graph, executed);
            executed.Add(next);
            patched.Add(next);
        }

        return patched;
    }
}
