using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Text.Json;

namespace WhaleGenie.Mcp;

/// <summary>The file contracts the MCP surface teaches: the engine catalogue, the editor catalogue and the graph document.</summary>
public static class McpFileSchemas
{
    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false,
    };

    private static readonly Dictionary<string, string> Files = new(StringComparer.OrdinalIgnoreCase)
    {
        ["action-semantics"] = "WhaleGenie.Mcp.Schemas.action-semantics.schema.json",
        ["action-display"] = "WhaleGenie.Mcp.Schemas.action-display.schema.json",
        ["graph"] = "WhaleGenie.Mcp.Schemas.graph.schema.json",
        ["protocol"] = "WhaleGenie.Mcp.Schemas.protocol.json",
    };

    /// <summary>The file names a client can ask for, in the order the protocol lists them.</summary>
    public static IReadOnlyList<string> Names { get; } = ["action-semantics", "action-display", "graph", "protocol"];

    /// <summary>One schema or machine-readable protocol document, or null for an unknown name.</summary>
    public static string? Read(string name)
    {
        if (!Files.TryGetValue(name, out var resource))
        {
            return null;
        }

        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(resource);
        if (stream is null)
        {
            return null;
        }

        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    /// <summary>The catalogue the protocol resource and the schema tool both answer from.</summary>
    public static string Catalogue()
    {
        var entries = new List<object>();
        foreach (var name in Names)
        {
            using var document = JsonDocument.Parse(Read(name)!);
            entries.Add(new
            {
                name,
                title = document.RootElement.TryGetProperty("title", out var title) ? title.GetString() : null,
                id = document.RootElement.TryGetProperty("$id", out var id) ? id.GetString() : null,
            });
        }

        return JsonSerializer.Serialize(new { files = entries }, Json);
    }
}
