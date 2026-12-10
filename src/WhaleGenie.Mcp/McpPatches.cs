using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

// Edits of a draft macro: its graph and the macro itself. It exists because resending a whole
// macro to change a single number is how a long macro gets truncated on the way in or edited in
// the wrong place — the client ends up rewriting what it did not mean to touch.
//
// A patch is one write or none. Every operation is applied to a copy, and the first refusal leaves
// the draft exactly as it was, so a wrong third operation cannot leave the first two behind.
internal static partial class McpPatches
{
    private const string Ops = "addNode, removeNode, setNode, addEdge, removeEdge, setEntry, setList, macro or declare";

    private static readonly HashSet<string> GraphOps = new(StringComparer.OrdinalIgnoreCase)
    {
        "addNode", "removeNode", "setNode", "addEdge", "removeEdge", "setEntry", "setList",
    };

    /// <summary>What one operation changed.</summary>
    internal sealed record Touch(string Op, string NodeId = "", string EdgeId = "", string Field = "");

    /// <summary>Why a patch was refused. Nothing has been written when this comes back.</summary>
    internal sealed record Refusal(
        string Code,
        string Message,
        string Hint,
        bool Retryable,
        object? Details);

    internal sealed record Outcome(MacroItem? Macro, IReadOnlyList<Touch> Touches, Refusal? Refused);

    /// <summary>Applies every operation or returns the first refusal. The macro handed in is never changed.</summary>
    public static Outcome Apply(MacroItem macro, JsonArray operations)
    {
        MacroItem copy;
        try
        {
            // The same deep copy the draft snapshot uses: a patch that is going to be refused must
            // not have half of itself sitting in the draft already.
            copy = MacroItem.FromJson(macro.ToJson());
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException)
        {
            return new Outcome(null, [],
                Refused(McpErrors.BadPatch, $"The macro could not be copied: {error.Message}",
                    "Use whalegenie_get_macro and whalegenie_put_macro for this macro.", true, null));
        }

        var touches = new List<Touch>();
        var index = 0;
        foreach (var node in operations)
        {
            index++;
            if (node is not JsonObject operation)
            {
                return new Outcome(null, touches, Refused(McpErrors.BadPatch,
                    $"Operation {index} is not an object.", $"Each operation is {{op, ...}} with op one of {Ops}.",
                    true, new { index }));
            }

            var refusal = Run(copy, operation, touches, index);
            if (refusal is not null)
            {
                return new Outcome(null, touches, refusal with { Details = refusal.Details ?? new { index } });
            }
        }

        return new Outcome(copy, touches, null);
    }

    private static Refusal? Run(MacroItem macro, JsonObject operation, List<Touch> touches, int index)
    {
        // The operation name is read without regard to case, so the labels a person sees and the
        // spelling a client sends both land here.
        var op = Text(operation["op"]).Trim();
        if (GraphOps.Contains(op))
        {
            var scope = Scope(macro, operation);
            if (scope.Error is { } error)
            {
                return error;
            }

            var changed = new List<GraphTouch>();
            if (McpGraphPatches.ApplyOne(scope.Document.Graph, operation, changed, index) is { } refusal)
            {
                return new Refusal(refusal.Code, refusal.Message, refusal.Hint, refusal.Retryable,
                    refusal.Details);
            }

            touches.AddRange(changed.Select(touch => new Touch(touch.Op, touch.NodeId, touch.EdgeId, touch.Field)));
            return null;
        }

        return op.ToLowerInvariant() switch
        {
            "macro" => Fields(macro, operation, touches),
            "declare" => Declare(macro, operation, touches),
            "" => Refused(McpErrors.BadPatch, "An operation has no op.", $"op is {Ops}.", true, null),
            var other => Refused(McpErrors.BadPatch, $"There is no operation \"{other}\".",
                $"op is {Ops}.", true, new { op = other }),
        };
    }
}
