using System;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;

namespace WhaleGenie.Bridge;

// The condition rows inside one field of the open form: groups, rows, joins and the edits on them.
// The session edits the draft, so the answer is the form again and not the document it came from.
internal sealed partial class GraphNodeFormBridge
{
    private Task<object?> ConditionAction(JsonElement parameters)
    {
        EditorConditionCommand command;
        try
        {
            command = parameters.Deserialize<EditorConditionCommand>(CommandOptions)
                ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
                    Strings.Get("Bridge.EditorNeedsField"));
        }
        catch (JsonException)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Bridge.EditorNeedsField"));
        }

        try
        {
            var session = Required();
            var step = command.StepId;
            var name = command.Name;
            if (step.Length == 0 || name.Length == 0)
            {
                throw new BridgeFailureException(BridgeErrors.BadArgument,
                    Strings.Get("Bridge.EditorNeedsField"));
            }

            var path = command.Path ?? (command.Index is { } index ? [index] : []);
            switch (command.Kind)
            {
                case "rowAdd":
                    session.ActionForm.AddConditionRow(name, path);
                    break;
                case "groupAdd":
                    session.ActionForm.AddConditionGroup(name, path);
                    break;
                case "rowRemove":
                    session.ActionForm.RemoveConditionNode(name, path);
                    break;
                case "row":
                    session.ActionForm.SetConditionRow(name, path, ConditionText(command.Field),
                        command.Value ?? string.Empty);
                    break;
                case "join":
                    session.ActionForm.SetConditionJoin(name, path, ConditionText(command.Join));
                    break;
                default:
                    throw new BridgeFailureException(BridgeErrors.BadArgument,
                        Strings.Get("Bridge.EditorNeedsField"));
            }

            return Task.FromResult<object?>(session.ActionForm.Snapshot());
        }
        catch (InvalidOperationException error)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, error.Message);
        }
    }

    private static string ConditionText(string? value)
        => value is { Length: > 0 }
            ? value
            : throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Bridge.EditorNeedsField"));
}
