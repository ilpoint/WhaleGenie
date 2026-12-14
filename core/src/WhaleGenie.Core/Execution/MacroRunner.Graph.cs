using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Core.Variables;

namespace WhaleGenie.Core.Execution;

// The graph side of a MacroRunner: one run state, one token, one step at a time.
public sealed partial class MacroRunner
{
    private bool _graphCaught;
    private bool _graphMode;
    private string? _graphBranch;
    private int _graphRepeat = 1;
    private Dictionary<string, IReadOnlyDictionary<string, ExecutableGraph>> _graphLists = [];
    private HashSet<string> _graphErrorSources = [];
    private List<string> _graphExecuted = [];

    /// <summary>
    /// Runs a graph through the same runner a tree macro uses. The graph executor chooses the
    /// next node; this method carries out one node at a time and keeps the run's variables, logs
    /// and clean-up around the whole walk. A prepare callback may patch a step from the data
    /// edges before it runs; <paramref name="prepare"/> is null for a graph with no data edges.
    /// </summary>
    public async Task<GraphRunResult> RunGraphAsync(ExecutableGraph graph,
        Func<ExecutableStep, ExecutableStep>? prepare = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(graph);
        if (Interlocked.Exchange(ref _running, 1) != 0)
        {
            throw new InvalidOperationException(
                "A MacroRunner runs one macro at a time; make a second one for a second run.");
        }

        try
        {
            return await RunGraphOnceAsync(graph, prepare, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            Volatile.Write(ref _running, 0);
        }
    }

    private async Task<GraphRunResult> RunGraphOnceAsync(ExecutableGraph graph,
        Func<ExecutableStep, ExecutableStep>? prepare, CancellationToken token)
    {
        var steps = graph.Nodes.Select(node => node.Step).ToList();
        _graphLists = graph.Nodes.ToDictionary(node => node.Step.Id, node => node.Lists, StringComparer.Ordinal);
        _graphErrorSources = ErrorSources(graph);
        _graphExecuted = [];
        _run.Begin(token, steps, InitialCallDepth);
        _here.Failure = null;
        _graphCaught = false;
        _graphMode = true;
        _graphBranch = null;
        Variables.Local.ResetDeclarations();
        Variables.Local.Capacity = ValueActions.LocalNameLimit;
        using var limit = InputRate is { } rate ? InputLimit.Scope(rate) : null;
        if (RunName.Trim().Length > 0)
        {
            Variables.Local.Set("sys.macroName", Value.FromText(RunName));
        }

        PrepareOutcomes(steps);
        Log(LogLevel.Info, 0, string.Empty, LogKeys.Start, steps.Count);
        if (Math.Abs(DelayScale - 1) > 0.001)
        {
            Log(LogLevel.Info, 0, string.Empty, LogKeys.Speed, DelayScale);
        }

        var errorSources = _graphErrorSources;

        try
        {
            var graphResult = await new GraphExecutor().RunAsync(
                graph,
                async (step, inputs, cancellationToken) =>
                {
                    var patched = prepare?.Invoke(step) ?? step;
                    if (errorSources.Contains(step.Id))
                    {
                        patched = WithStopRule(patched);
                    }

                    ApplyCaught(inputs);
                    if (inputs.TryGetValue(GraphPorts.RepeatIndex, out var round) && round is int index)
                    {
                        Variables.Local.Set(VariableStore.LoopIndexName, Value.FromNumber(index));
                    }

                    _graphBranch = null;
                    _graphRepeat = 1;
                    var signal = await RunStep(patched, 0, cancellationToken).ConfigureAwait(false);
                    if (_graphBranch is { } branch)
                    {
                        var repeat = _graphRepeat;
                        _graphBranch = null;
                        _graphRepeat = 1;
                        return new GraphNodeResult
                        {
                            Branch = branch,
                            Repeat = repeat,
                            ExecutedNodeIds = _graphExecuted,
                        };
                    }

                    return signal switch
                    {
                        Signal.Failed => new GraphNodeResult
                        {
                            Failed = true,
                            FailureKey = _here.Failure?.Key ?? RunKeys.Failed,
                            FailureDetail = _here.Failure?.Detail ?? string.Empty,
                            Attempts = 1,
                            ExecutedNodeIds = _graphExecuted,
                        },
                        Signal.Stop => new GraphNodeResult { Stopped = true, ExecutedNodeIds = _graphExecuted },
                        Signal.Return => new GraphNodeResult { Stopped = true, ExecutedNodeIds = _graphExecuted },
                        Signal.Break or Signal.Continue => new GraphNodeResult
                        {
                            Failed = true,
                            FailureKey = LoopControlKey(signal),
                            Attempts = 1,
                            ExecutedNodeIds = _graphExecuted,
                        },
                        _ => new GraphNodeResult { ExecutedNodeIds = _graphExecuted },
                    };
                },
                token).ConfigureAwait(false);

            var unhandled = graphResult.Failures.LastOrDefault(failure => !failure.Handled);
            var status = graphResult.Stopped ? RunStatus.Stopped
                : unhandled is null ? RunStatus.Completed : RunStatus.Failed;
            var outcome = new RunResult(status, unhandled?.Key ?? string.Empty,
                unhandled?.Detail ?? string.Empty, graphResult.ExecutedNodeIds.Count);
            Log(LogLevel.Info, 0, string.Empty, SummaryKey(status), outcome.Steps);
            if (status is RunStatus.Failed)
            {
                LeaveFailureLog();
            }

            return new GraphRunResult
            {
                ExecutedNodeIds = graphResult.ExecutedNodeIds,
                Failures = graphResult.Failures,
                Stopped = graphResult.Stopped,
                Outcome = outcome,
            };
        }
        catch (OperationCanceledException)
        {
            Log(LogLevel.Warn, 0, string.Empty, LogKeys.Stopped, _run.Executed);
            return new GraphRunResult
            {
                ExecutedNodeIds = [],
                Stopped = true,
                Outcome = new RunResult(RunStatus.Stopped, string.Empty, string.Empty, 0),
            };
        }
        finally
        {
            _graphMode = false;
            _graphBranch = null;
            _graphRepeat = 1;
            _graphLists = [];
            _graphErrorSources = [];
            _graphExecuted = [];
            ClearCaught();
            LetGoOfHeldInput();
            _run.Cleanup?.Dispose();
            _run.Cleanup = null;
        }
    }

    private static HashSet<string> ErrorSources(ExecutableGraph graph)
    {
        var sources = new HashSet<string>(StringComparer.Ordinal);
        void Collect(ExecutableGraph current)
        {
            foreach (var edge in current.Edges.Where(edge => edge.Kind == GraphPorts.Error))
            {
                sources.Add(edge.FromNode);
            }

            foreach (var node in current.Nodes)
            {
                foreach (var child in node.Lists.Values)
                {
                    Collect(child);
                }
            }
        }

        Collect(graph);
        return sources;
    }

    /// <summary>
    /// Runs one child list through the same graph walker, with the runner's own variables and
    /// failure context. Used by loops whose branch cannot be expressed as one GraphExecutor
    /// branch (condition and item lists are decided here, round by round).
    /// </summary>
    private async Task<Signal> RunGraphChildAsync(ExecutableStep parent, int depth, CancellationToken token,
        string list = "body")
    {
        if (!_graphLists.TryGetValue(parent.Id, out var lists)
            || !lists.TryGetValue(list, out var child))
        {
            return Signal.Normal;
        }

        PrepareOutcomes(child.Nodes.Select(node => node.Step).ToList());
        var result = await new GraphExecutor().RunAsync(
            child,
            async (step, inputs, cancellationToken) =>
            {
                var patched = _graphErrorSources.Contains(step.Id) ? WithStopRule(step) : step;
                ApplyCaught(inputs);
                var signal = await RunStep(patched, depth + 1, cancellationToken).ConfigureAwait(false);
                return signal switch
                {
                    Signal.Failed => new GraphNodeResult
                    {
                        Failed = true,
                        FailureKey = _here.Failure?.Key ?? RunKeys.Failed,
                        FailureDetail = _here.Failure?.Detail ?? string.Empty,
                    },
                    Signal.Stop or Signal.Return => new GraphNodeResult { Stopped = true },
                    Signal.Break or Signal.Continue => new GraphNodeResult
                    {
                        Failed = true,
                        FailureKey = LoopControlKey(signal),
                    },
                    _ => new GraphNodeResult(),
                };
            },
            token).ConfigureAwait(false);

        _graphExecuted.AddRange(result.ExecutedNodeIds.Select(id => parent.Id + "/" + id));
        return result.Stopped ? Signal.Stop : result.Failed ? Signal.Failed : Signal.Normal;
    }

    private void ApplyCaught(IReadOnlyDictionary<string, object?> inputs)
    {
        if (!inputs.TryGetValue(GraphPorts.CaughtKey, out var key))
        {
            if (_graphCaught)
            {
                ClearCaught();
            }

            return;
        }

        Variables.Local.Set(CaughtKeyName, Value.FromText(key?.ToString() ?? string.Empty));
        Variables.Local.Set(CaughtDetailName,
            Value.FromText(inputs[GraphPorts.CaughtDetail]?.ToString() ?? string.Empty));
        Variables.Local.Set("caught.node",
            Value.FromText(inputs[GraphPorts.CaughtNode]?.ToString() ?? string.Empty));
        Variables.Local.Set("caught.attempts",
            Value.FromText(inputs[GraphPorts.CaughtAttempts]?.ToString() ?? string.Empty));
        _graphCaught = true;
    }

    private void ClearCaught()
    {
        Variables.Local.Remove(CaughtKeyName);
        Variables.Local.Remove(CaughtDetailName);
        Variables.Local.Remove("caught.node");
        Variables.Local.Remove("caught.attempts");
        _graphCaught = false;
    }

    /// <summary>
    /// A node with an error edge decides through that edge, not through the step's own rule. Its
    /// rule is made Stop so the tree runner hands the failure back to the graph walker.
    /// </summary>
    private static ExecutableStep WithStopRule(ExecutableStep step)
        => new()
        {
            Type = step.Type,
            Id = step.Id,
            Parameters = step.Parameters,
            Meta = new StepMeta
            {
                Comment = step.Meta.Comment,
                IsEnabled = step.Meta.IsEnabled,
                TimeoutMs = step.Meta.TimeoutMs,
                RetryCount = step.Meta.RetryCount,
                RetryDelayMs = step.Meta.RetryDelayMs,
                RetryBackoff = step.Meta.RetryBackoff,
                DelayBeforeMs = step.Meta.DelayBeforeMs,
                DelayAfterMs = step.Meta.DelayAfterMs,
                OnError = StepErrorAction.Stop,
            },
        };
}