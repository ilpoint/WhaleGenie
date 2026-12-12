using System.Text.Json.Nodes;

namespace WhaleGenie.Models;

/// <summary>
/// The file boundary of a macro graph: what goes under the macro's <c>graph</c> field and what
/// comes back. Keeping the field name here means a reader and a writer cannot drift apart.
/// </summary>
public static class GraphFile
{
    public static JsonObject Write(MacroGraph graph) => graph.ToJson();

    public static MacroGraph Read(JsonObject? node) => MacroGraph.FromJson(node);
}
