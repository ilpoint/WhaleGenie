using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using WhaleGenie.Mcp;

namespace WhaleGenie.Mcp.Tests;

/// <summary>The JSON contracts the MCP surface teaches: schemas, protocol page and shared samples.</summary>
public class McpSchemaTests
{
    [Fact]
    public void Every_schema_is_embedded_and_parses()
    {
        foreach (var name in McpFileSchemas.Names)
        {
            var text = McpFileSchemas.Read(name);
            Assert.False(string.IsNullOrWhiteSpace(text), name);
            using var document = JsonDocument.Parse(text!);
            if (name != "protocol")
            {
                Assert.True(document.RootElement.TryGetProperty("$schema", out var schema), name);
                Assert.Contains("2020-12", schema.GetString());
            }
        }

        using var catalogue = JsonDocument.Parse(McpFileSchemas.Catalogue());
        Assert.Equal(McpFileSchemas.Names.Count, catalogue.RootElement.GetProperty("files").GetArrayLength());
    }

    [Fact]
    public void Shared_samples_have_the_required_file_shape()
    {
        var root = Root();
        using var action = JsonDocument.Parse(File.ReadAllText(Path.Combine(root,
            "tests", "fixtures", "schema", "action-semantics.sample.json")));
        var one = action.RootElement[0];
        Assert.True(one.TryGetProperty("Key", out _));
        Assert.True(one.TryGetProperty("Category", out _));
        Assert.True(one.TryGetProperty("Parameters", out _));
        Assert.True(one.TryGetProperty("Returns", out _));

        using var graph = JsonDocument.Parse(File.ReadAllText(Path.Combine(root,
            "tests", "fixtures", "schema", "graph.sample.json")));
        Assert.True(graph.RootElement.TryGetProperty("entry", out _));
        Assert.True(graph.RootElement.TryGetProperty("nodes", out var nodes));
        Assert.True(graph.RootElement.TryGetProperty("edges", out _));
        Assert.Equal("n1", nodes[0].GetProperty("id").GetString());
    }

    [Fact]
    public void An_unknown_schema_answers_with_the_available_names()
    {
        var missing = McpFileSchemas.Read("not-a-schema");
        Assert.Null(missing);
        Assert.Equal(["action-semantics", "action-display", "graph", "protocol"],
            McpFileSchemas.Names);
    }

    private static string Root()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null
            && !File.Exists(Path.Combine(directory.FullName, "WhaleGenie.slnx")))
        {
            directory = directory.Parent;
        }

        return directory?.FullName ?? throw new InvalidOperationException("repo root not found");
    }
}
