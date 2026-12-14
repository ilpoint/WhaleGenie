using System;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

/// <summary>
/// A desktop pick for one node parameter. The page says which action, which parameter, what it
/// holds and what the node's other fields say; the host puts the native overlay up and hands back
/// the value the file would keep. The page writes it into its own graph, like any other edit.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    private async Task<object?> Pick(JsonElement parameters)
    {
        var type = Given(parameters, "type");
        var name = Given(parameters, "parameter");
        var action = type is { Length: > 0 } ? ActionCatalog.Find(type) : null;
        var parameter = action?.Parameters.FirstOrDefault(candidate =>
            string.Equals(candidate.Name, name, StringComparison.Ordinal));
        if (action is null || parameter is null || pickers is null || !GraphPick.TryKind(parameter, out var kind))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, Strings.Get("Graph.PickUnavailable"));
        }

        var current = parameters.TryGetProperty("value", out var given)
            && given.ValueKind is not JsonValueKind.Undefined and not JsonValueKind.Null
            ? JsonNode.Parse(given.GetRawText())
            : null;
        var nodeParameters = parameters.TryGetProperty("params", out var all)
            && all.ValueKind == JsonValueKind.Object
            ? JsonNode.Parse(all.GetRawText()) as JsonObject
            : null;
        var result = await pickers.PickAsync(GraphPick.Request(kind, nodeParameters));
        return new { chosen = result.Chosen, value = GraphPick.Apply(kind, current, result) };
    }
}
