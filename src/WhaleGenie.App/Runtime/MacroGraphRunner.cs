using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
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
                steps.Add(step);
                return Task.FromResult(new GraphNodeResult());
            },
            cancellationToken).ConfigureAwait(false);

        var run = await runner.RunAsync(steps, cancellationToken).ConfigureAwait(false);
        return new GraphRunOutcome(order, run);
    }
}
