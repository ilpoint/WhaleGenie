using System;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Execution;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>
/// The graph-side run path: validate the document, turn it into the engine's executable graph and
/// let the core scheduler order it. The tree runner stays the default the debugger drives; this is
/// the path a caller takes when the macro it holds is a graph.
/// </summary>
public sealed class MacroGraphExecutor
{
    private readonly GraphExecutor _executor = new();

    public async Task<GraphRunResult> RunAsync(
        MacroGraph graph,
        GraphNodeRunner runner,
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

        var executable = MacroGraphConverter.ToExecutable(graph);
        return await _executor.RunAsync(executable, runner, cancellationToken).ConfigureAwait(false);
    }
}
