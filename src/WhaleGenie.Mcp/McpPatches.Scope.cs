using System;
using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

// Which document an operation works on, and the small readers every operation shares.
internal static partial class McpPatches
{
    private const string TopLevel = "main";

    /// <summary>
    /// The document an operation names: the macro's own graph, or the graph of a submacro it
    /// carries. A submacro is written <c>sub:名字</c>, or <c>sub:a/sub:b</c> for one inside
    /// another; nothing at all means the macro itself.
    /// </summary>
    private static (MacroItem Document, string Label, Refusal? Error) Scope(
        MacroItem macro, JsonObject operation)
    {
        var written = Text(operation["macro"]).Trim();
        if (written.Length == 0 || string.Equals(written, TopLevel, StringComparison.OrdinalIgnoreCase))
        {
            return (macro, TopLevel, null);
        }

        var here = macro;
        var label = TopLevel;
        foreach (var segment in written.Split('/'))
        {
            var asked = segment.Trim();
            var name = asked.StartsWith("sub:", StringComparison.OrdinalIgnoreCase)
                ? asked[4..].Trim()
                : asked;

            var sub = here.SubMacros.FirstOrDefault(candidate =>
                string.Equals(candidate.Name.Trim(), name, StringComparison.OrdinalIgnoreCase));
            if (sub is null)
            {
                return (here, written, Refused(McpErrors.BadArgument,
                    $"There is no submacro named \"{name}\" in \"{here.Name}\".",
                    "Call whalegenie_get_macro: its outline lists the submacros it carries, and the label is the path to send back.",
                    true, new { macro = name, submacros = here.SubMacros.Select(child => child.Name).ToList() }));
            }

            label = label == TopLevel ? "sub:" + sub.Name.Trim() : label + "/sub:" + sub.Name.Trim();
            here = sub;
        }

        return (here, label, null);
    }

    private static Refusal Refused(string code, string message, string hint, bool retryable,
        object? details) => new(code, message, hint, retryable, details);

    private static string Text(JsonNode? node)
        => node switch
        {
            null => string.Empty,
            JsonValue value when value.TryGetValue<string>(out var text) => text,

            // A number or a truth value written as JSON is still what the caller meant: refusing it
            // because it is not a string would make a client quote every count.
            JsonValue value => value.ToJsonString(),
            _ => node.ToJsonString(),
        };
}
