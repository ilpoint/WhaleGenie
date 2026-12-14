using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using WhaleGenie.Models;

namespace WhaleGenie.Domain.Tests;

/// <summary>The port contract shared by the editor, the host and the MCP surface.</summary>
public class ActionPortFixtureTests
{
    [Fact]
    public void The_port_fixture_matches_the_action_catalogue()
    {
        var root = JsonDocument.Parse(File.ReadAllText(
            RepoPaths.Path("tests", "fixtures", "graph", "ports.json"))).RootElement;
        var names = new HashSet<string>(StringComparer.Ordinal);
        foreach (var action in root.EnumerateObject())
        {
            names.Add(action.Name);
            var definition = ActionCatalog.Find(action.Name);
            Assert.NotNull(definition);
            Assert.Equal(Strings(action.Value, "ports"), definition!.Ports);
            Assert.Equal(Strings(action.Value, "outputs"), definition.Outputs);
            Assert.Equal(Strings(action.Value, "summary"), definition.Summary);
        }

        Assert.Equal(ActionCatalog.Definitions.Select(definition => definition.Key).Order(),
            names.Order());
    }

    private static List<string> Strings(JsonElement action, string property)
        => [.. action.GetProperty(property).EnumerateArray().Select(value => value.GetString()!)];
}
