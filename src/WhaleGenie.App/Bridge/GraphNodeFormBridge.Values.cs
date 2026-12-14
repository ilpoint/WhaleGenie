using System;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;
using WhaleGenie.ValueEditing;

namespace WhaleGenie.Bridge;

// The value editor the action form opens on one field, row cell or condition side. A confirmed
// value answers the session's own outcome: the popup is the only page that reads it.
internal sealed partial class GraphNodeFormBridge
{
    private Task<object?> ValueAction(JsonElement parameters)
    {
        EditorValueCommand command;
        try
        {
            command = parameters.Deserialize<EditorValueCommand>(CommandOptions)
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
            return Task.FromResult<object?>(command switch
            {
                EditorValueOpenCommand open => OpenValue(open),
                EditorValueKeyCommand key => Required().ValueCommand(new ValueEditorCommand(
                    key.Action,
                    Token: key.Token,
                    Name: key.Name,
                    Sign: key.Sign,
                    Group: key.Group,
                    Text: key.Text,
                    Path: key.Path,
                    Target: key.Target,
                    After: key.After,
                    Number: key.Number,
                    Direction: key.Direction,
                    At: key.At,
                    Width: key.Width,
                    Append: key.Append)),
                EditorValueConfirmCommand => Required().ConfirmValue(),
                EditorValueCancelCommand => Required().CancelValue(),
                _ => throw new BridgeFailureException(BridgeErrors.BadArgument,
                    Strings.Get("Bridge.EditorNeedsField")),
            });
        }
        catch (InvalidOperationException error)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, error.Message);
        }
    }

    private EditorValueSnapshot OpenValue(EditorValueOpenCommand open)
    {
        if (open.Argument is { Length: > 0 })
        {
            return Required().OpenCallArgumentValue(open.Argument);
        }

        if (open.DeclarationIndex is { } declaration)
        {
            return Required().OpenDeclarationValue(declaration);
        }

        if (open.GlobalDraft == true)
        {
            return Required().OpenGlobalValue();
        }

        if (open.VariableName is { Length: > 0 })
        {
            return Required().OpenVariableValue(open.VariableFamily ?? "local", open.VariableName);
        }

        if (open.Step.Length == 0 || open.Parameter.Length == 0)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Bridge.EditorNeedsField"));
        }

        if (open.RowIndex is >= 0 && open.Column is { Length: > 0 })
        {
            return Required().OpenRowValue(open.Step, open.Parameter, open.RowIndex.Value,
                open.Column);
        }

        if (open.ConditionPath is not null && open.ConditionField is { Length: > 0 })
        {
            return Required().OpenConditionValue(open.Step, open.Parameter,
                open.ConditionPath, open.ConditionField);
        }

        return Required().OpenValue(open.Step, open.Parameter);
    }
}
