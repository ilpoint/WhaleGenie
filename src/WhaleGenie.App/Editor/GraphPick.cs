using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;

namespace WhaleGenie.Editor;

/// <summary>Which desktop picker a graph parameter asks for.</summary>
internal enum GraphPickKind
{
    Window,
    Color,
    Element,
    Browser,
}

/// <summary>What a picker is asked for: the page a browser element is picked on.</summary>
internal sealed record GraphPickRequest(GraphPickKind Kind, string Url, string Profile);

/// <summary>What a picker came back with, whether it was taken or dismissed.</summary>
internal sealed record GraphPickResult(
    bool Chosen,
    string Colour,
    string Selector,
    string WindowTitle,
    string WindowRuleJson)
{
    public static GraphPickResult Cancelled { get; } =
        new(false, string.Empty, string.Empty, string.Empty, string.Empty);
}

/// <summary>The one door the bridge uses to put a desktop overlay up, so the session stays headless.</summary>
internal interface IGraphPickerHost
{
    Task<GraphPickResult> PickAsync(GraphPickRequest request);
}

/// <summary>
/// The picker's question and answer for one parameter, as plain data: which picker a field asks
/// for, what the node already says about the page a browser element lives on, and the value the
/// file would keep once the picker has answered.
/// </summary>
internal static class GraphPick
{
    /// <summary>
    /// The picker a field asks for, when this page can offer it. A row table is picked row by row
    /// and the panel has no row editor yet, so only a whole value is picked here.
    /// </summary>
    public static bool TryKind(ActionParameter parameter, out GraphPickKind kind)
    {
        switch (parameter.Picker)
        {
            case ActionPickerKind.Window when parameter.Shape is ActionValueShape.WindowRule:
                kind = GraphPickKind.Window;
                return true;
            case ActionPickerKind.Color when parameter.Shape is ActionValueShape.Text:
                kind = GraphPickKind.Color;
                return true;
            case ActionPickerKind.Element when parameter.Shape is ActionValueShape.Text:
                kind = GraphPickKind.Element;
                return true;
            case ActionPickerKind.Browser when parameter.Shape is ActionValueShape.Text:
                kind = GraphPickKind.Browser;
                return true;
            default:
                kind = default;
                return false;
        }
    }

    /// <summary>The question for a picker; the node's own url and profile say which page is picked on.</summary>
    public static GraphPickRequest Request(GraphPickKind kind, JsonObject? nodeParameters)
        => new(kind, Text(nodeParameters?["url"]), Text(nodeParameters?["profile"]));

    /// <summary>The value the file keeps once the picker answered, or null when there is nothing to write.</summary>
    public static JsonNode? Apply(GraphPickKind kind, JsonNode? current, GraphPickResult result)
    {
        if (!result.Chosen)
        {
            return null;
        }

        switch (kind)
        {
            case GraphPickKind.Window:
                if (!WindowRule.TryParse(result.WindowRuleJson, out var picked))
                {
                    return null;
                }

                // The picker answers with the default comparison; the field keeps the one it already chose.
                if (current is JsonObject now && WindowRule.TryParse(now.ToJsonString(), out var kept))
                {
                    picked = picked with
                    {
                        How = kept.How,
                        CaseSensitive = kept.CaseSensitive,
                        Trim = kept.Trim,
                        Multiline = kept.Multiline,
                    };
                }

                return picked.ToJson();
            case GraphPickKind.Color:
                return PixelColor.TryParse(result.Colour, out var colour)
                    ? JsonValue.Create(colour.ToHex())
                    : null;
            case GraphPickKind.Element:
            case GraphPickKind.Browser:
                return result.Selector.Length > 0 ? JsonValue.Create(result.Selector) : null;
            default:
                return null;
        }
    }

    private static string Text(JsonNode? node)
        => node is JsonValue value && value.TryGetValue<string>(out var text) ? text : string.Empty;
}
