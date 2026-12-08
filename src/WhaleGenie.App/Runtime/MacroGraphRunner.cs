using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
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
    private readonly MacroGraphExecutor _executor = new();

    public virtual async Task<GraphRunOutcome> RunAsync(MacroGraph graph, MacroRunner runner,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(graph);
        ArgumentNullException.ThrowIfNull(runner);

var steps = new List<ExecutableStep>();
        var order = await _executor.RunAsync(graph,
            (step, _, _) =>
            {
                // A data edge hands a variable reference, not a value read now: the upstream step is
                // already in this list, so the downstream parameter points at its return name and the
                // tree runner resolves it at the moment the downstream step runs.
                steps.Add(Patch(step, graph.Edges, steps));
                return Task.FromResult(new GraphNodeResult());
            },
            cancellationToken).ConfigureAwait(false);

        var run = await runner.RunAsync(steps, cancellationToken).ConfigureAwait(false);
        return new GraphRunOutcome(order, run);
    }

    internal static ExecutableStep Patch(ExecutableStep step, IReadOnlyList<GraphEdge> edges,
        List<ExecutableStep> executed)
    {
        var parameters = step.Parameters.ToList();
        foreach (var edge in edges.Where(edge => edge.Kind == GraphFields.Data && edge.To.Node == step.Id))
        {
            var source = executed.LastOrDefault(candidate => candidate.Id == edge.From.Node);
            if (source is null)
            {
                continue;
            }

            var key = edge.From.Port.StartsWith("result:", StringComparison.Ordinal)
                ? edge.From.Port["result:".Length..]
                : edge.From.Port;
            var name = source.Return(key);
            if (string.IsNullOrEmpty(name))
            {
                continue;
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

        return new ExecutableStep
        {
            Type = step.Type,
            Id = step.Id,
            Parameters = parameters,
            Meta = step.Meta,
        };
    }
}
