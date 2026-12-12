using System.Collections.Generic;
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
}

/// <summary>Runs one step; the application binds this to the action runner.</summary>
public delegate Task<GraphNodeResult> GraphNodeRunner(
    ExecutableStep step,
    IReadOnlyDictionary<string, object?> inputs,
    CancellationToken cancellationToken);

/// <summary>What one graph run did, as node ids in execution order (child runs are prefixed by parent).</summary>
public sealed class GraphRunResult
{
    public IReadOnlyList<string> ExecutedNodeIds { get; init; } = [];
}
