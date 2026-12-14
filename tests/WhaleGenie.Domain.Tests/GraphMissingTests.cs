using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Recording;
using WhaleGenie.Models;
using WhaleGenie.Runtime;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// When a parameter counts as missing, read from the fixture the browser's own tests read, so the
/// two sides cannot drift: a parameter the catalogue answers for a node is not a gap, and what the
/// recorder writes is complete as it stands.
/// </summary>
public class GraphMissingTests
{
    private static JsonElement Fixture() => JsonDocument.Parse(
        File.ReadAllText(RepoPaths.Path("webui", "tests", "fixtures", "graph", "missing.json"))).RootElement;

    [Fact]
    public void A_parameter_is_missing_as_the_fixture_says()
    {
        foreach (var row in Fixture().GetProperty("cases").EnumerateArray())
        {
            var action = row.GetProperty("action").GetString()!;
            var name = row.GetProperty("parameter").GetString()!;
            var node = new GraphNode
            {
                Id = "n",
                Type = action,
                Parameters = JsonNode.Parse(row.GetProperty("controls").GetRawText())!.AsObject(),
            };

            var missing = Missing(Graph(node)).Contains(name);
            Assert.Equal(row.GetProperty("missing").GetBoolean(), missing);
        }
    }

    [Fact]
    public void What_the_recorder_writes_is_complete_as_it_stands()
    {
        foreach (var row in Fixture().GetProperty("recorded").EnumerateArray())
        {
            var kind = Enum.Parse<RecordedActionKind>(row.GetProperty("kind").GetString()!);
            var step = new RecordedAction(kind, Key: "Enter", X: 10, Y: 20, Amount: 3, DurationMs: 40).ToStep();
            var graph = StepsToGraph.FromSteps([step]);

            Assert.Equal(row.GetProperty("action").GetString(), step.Type);
            Assert.Equal(
                row.GetProperty("parameters").EnumerateArray().Select(value => value.GetString()),
                step.Parameters.Select(parameter => parameter.Name));
            Assert.Equal(row.GetProperty("missing").EnumerateArray().Select(value => value.GetString()), Missing(graph));
        }
    }

    [Fact]
    public void The_catalogue_asks_for_as_many_parameters_as_the_fixture_counts()
    {
        var required = ActionSemanticsCatalog.All
            .SelectMany(action => action.Parameters)
            .Where(parameter => parameter.Required)
            .ToList();

        Assert.Equal(Fixture().GetProperty("counts").GetProperty("required").GetInt32(), required.Count);
        Assert.Equal(
            Fixture().GetProperty("counts").GetProperty("asked").GetInt32(),
            required.Count(parameter => parameter.DefaultValue.Length == 0
                && parameter.EmptyMeans is null
                && parameter.Shape is not (ActionValueShape.Bool or ActionValueShape.Steps)));
    }

    private static MacroGraph Graph(GraphNode node)
    {
        var graph = new MacroGraph { Entry = node.Id };
        graph.Nodes.Add(node);
        return graph;
    }

    private static List<string> Missing(MacroGraph graph)
        => GraphValidator.Validate(graph)
            .Where(problem => problem.Code == GraphProblemCode.MissingParameter)
            .Select(problem => problem.Detail)
            .ToList();
}
