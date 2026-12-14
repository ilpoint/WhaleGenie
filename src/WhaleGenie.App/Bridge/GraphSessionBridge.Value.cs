using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Execution;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

/// <summary>
/// The shared value window on one node parameter. The page says which action, which parameter and
/// what it currently holds; a confirmed value goes back as the JSON the file keeps and the page
/// writes it into its own graph, so undo, validation and the unsaved guard all still apply.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    private static readonly JsonSerializerOptions ValueOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    private GraphValueSession? _value;

    private Task<object?> Value(JsonElement parameters)
    {
        switch (Given(parameters, "kind"))
        {
            case "open":
                return Task.FromResult<object?>(OpenValue(parameters));
            case "command":
                {
                    var command = parameters.Deserialize<EditorValueKeyCommand>(ValueOptions);
                    if (command is null)
                    {
                        throw BadArgument();
                    }

                    return Task.FromResult<object?>(RequiredValue().Execute(command));
                }
            case "confirm":
                {
                    var outcome = RequiredValue().Confirm();
                    if (outcome.Closed)
                    {
                        _value = null;
                    }

                    return Task.FromResult<object?>(Answer(outcome));
                }

            case "cancel":
                {
                    var outcome = RequiredValue().Cancel();
                    _value = null;
                    return Task.FromResult<object?>(Answer(outcome));
                }

            default:
                throw BadArgument();
        }
    }

    private EditorValueSnapshot OpenValue(JsonElement parameters)
    {
        var type = Given(parameters, "type");
        var name = Given(parameters, "parameter");
        var action = type is { Length: > 0 } ? ActionCatalog.Find(type) : null;
        var parameter = action?.Parameters.FirstOrDefault(candidate =>
            string.Equals(candidate.Name, name, StringComparison.Ordinal));
        if (action is null || parameter is null)
        {
            throw BadArgument();
        }

        // Rows, step lists, pictures, points, rectangles and window rules are edited in their own
        // shapes; the value window only knows one whole value.
        if (parameter.Shape is not (ActionValueShape.Text or ActionValueShape.Number
            or ActionValueShape.Bool or ActionValueShape.Choice))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Graph.ValueNotEditable"));
        }

        var value = parameters.TryGetProperty("value", out var given)
            && given.ValueKind is not JsonValueKind.Undefined and not JsonValueKind.Null
            ? JsonNode.Parse(given.GetRawText())
            : null;
        _value = new GraphValueSession();
        var shown = string.IsNullOrWhiteSpace(parameter.Label) ? parameter.Name : parameter.Label;
        return _value.Open(action, parameter, value, Choices(), action.LocalName + " · " + shown);
    }

    /// <summary>The names the wall offers: this graph's own steps, the project's globals and the macro's declarations.</summary>
    private IReadOnlyList<VariableChoice> Choices()
    {
        var steps = MacroGraphSteps.ToSteps(graphs.Current);
        var macro = graphs.Macro;
        IEnumerable<VariableDefinition> globals = workspace is { } project ? project.Variables.Globals : [];
        return VariableChoices.For(steps, globals, macro?.Parameters, macro?.Results, macro?.Locals);
    }

    private GraphValueSession RequiredValue() => _value ?? throw BadArgument();

    private static BridgeFailureException BadArgument()
        => new(BridgeErrors.BadArgument, Strings.Get("Bridge.BadArgument"));

    private static object Answer(GraphValueOutcome outcome)
        => new
        {
            closed = outcome.Closed,
            applied = outcome.Applied,
            snapshot = outcome.Snapshot,
            value = outcome.Value,
        };
}
