using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace WhaleGenie.Core.Execution;

/// <summary>Names of the ports an execution graph connects.</summary>
public static class GraphPorts
{
    public const string Exec = "exec";

    public const string Data = "data";

    public const string ExecIn = "exec-in";

    public const string ExecOut = "exec-out";

    public const string ParamPrefix = "param:";

    public const string ResultPrefix = "result:";

    /// <summary>The edge kind a failure takes instead of the normal execution edge.</summary>
    public const string Error = "error";

    /// <summary>The source port of an error edge.</summary>
    public const string ErrorOut = "error-out";

    /// <summary>The inputs an error edge hands the node it points at, alongside its data inputs.</summary>
    public const string CaughtKey = "caught.key";

    public const string CaughtDetail = "caught.detail";

    public const string CaughtNode = "caught.node";

    public const string CaughtAttempts = "caught.attempts";

    /// <summary>The zero-based round while a child graph is repeated.</summary>
    public const string RepeatIndex = "graph.repeatIndex";
}

/// <summary>
/// A runnable graph: the entry step, the nodes and the edges. The editor owns a richer shape; this
/// is what the runner needs, so the engine does not depend on the file model.
/// </summary>
public sealed class ExecutableGraph
{
    public required string EntryId { get; init; }

    public IReadOnlyList<ExecutableGraphNode> Nodes { get; init; } = [];

    public IReadOnlyList<ExecutableGraphEdge> Edges { get; init; } = [];
}

/// <summary>One step and the child graphs its control-flow lists hold.</summary>
public sealed class ExecutableGraphNode
{
    public required ExecutableStep Step { get; init; }

    public IReadOnlyDictionary<string, ExecutableGraph> Lists { get; init; }
        = new Dictionary<string, ExecutableGraph>();
}

/// <summary>One directed connection between two nodes.</summary>
public sealed class ExecutableGraphEdge
{
    public string Id { get; init; } = string.Empty;

    public string Kind { get; init; } = GraphPorts.Exec;

    public string FromNode { get; init; } = string.Empty;

    public string FromPort { get; init; } = string.Empty;

    public string ToNode { get; init; } = string.Empty;

    public string ToPort { get; init; } = string.Empty;
}

/// <summary>What one node produced: values by result key, and the branch a container chose.</summary>
public sealed class GraphNodeResult
{
    public IReadOnlyDictionary<string, object?> Outputs { get; init; }
        = new Dictionary<string, object?>();

    /// <summary>The child list to run after the node, or null for a plain step.</summary>
    public string? Branch { get; init; }

    /// <summary>How many times to run the chosen branch; zero skips it.</summary>
    public int Repeat { get; init; } = 1;

    /// <summary>True when this attempt did not work; the graph then takes the node's error edge.</summary>
    public bool Failed { get; init; }

    /// <summary>The failure key of <see cref="Failed"/>; empty means <see cref="RunKeys.Failed"/>.</summary>
    public string FailureKey { get; init; } = string.Empty;

    /// <summary>What the run knows about this particular failure, beside its key.</summary>
    public string FailureDetail { get; init; } = string.Empty;

    /// <summary>How many tries this node made before it failed; one for a single attempt.</summary>
    public int Attempts { get; init; } = 1;

    /// <summary>The run itself was stopped while this node was executing; the graph ends here.</summary>
    public bool Stopped { get; init; }

    /// <summary>Child nodes carried out by a container before it returned, already prefixed.</summary>
    public IReadOnlyList<string> ExecutedNodeIds { get; init; } = [];
}

/// <summary>One failure a graph run met, and whether an error edge or a failure rule took it.</summary>
public sealed record GraphNodeFailure(
    string NodeId,
    string Key,
    string Detail,
    int Attempts,
    bool Handled);

/// <summary>Runs one step; the application binds this to the action runner.</summary>
public delegate Task<GraphNodeResult> GraphNodeRunner(
    ExecutableStep step,
    IReadOnlyDictionary<string, object?> inputs,
    CancellationToken cancellationToken);

/// <summary>What one graph run did, as node ids in execution order (child runs are prefixed by parent).</summary>
public sealed class GraphRunResult
{
    public IReadOnlyList<string> ExecutedNodeIds { get; init; } = [];

    /// <summary>Every failure the run met, including ones an error edge handled.</summary>
    public IReadOnlyList<GraphNodeFailure> Failures { get; init; } = [];

    /// <summary>True when a failure was left without an error edge or a rule that handled it.</summary>
    public bool Failed => Failures.Any(failure => !failure.Handled);

    /// <summary>The run was stopped from inside a step; no failure is reported.</summary>
    public bool Stopped { get; init; }

    /// <summary>The run result that produced this graph walk, when a MacroRunner drove it.</summary>
    public RunResult? Outcome { get; init; }
}
