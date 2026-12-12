using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// What a node holds has to be a value the catalogue allows, read from the fixture the browser's
/// own tests read, so the two sides cannot drift: the range a number's unit gives it, and the
/// options a choice offers.
/// </summary>
public class GraphValueRangeTests
{
    private static JsonElement Fixture() => JsonDocument.Parse(
        File.ReadAllText(RepoPaths.Path("webui", "tests", "fixtures", "graph", "ranges.json"))).RootElement;

    private static List<string> Problems(string action, string parameter, JsonNode value)
    {
        var node = new GraphNode { Id = "n", Type = action, Parameters = new JsonObject { [parameter] = value } };
        var graph = new MacroGraph { Entry = "n" };
        graph.Nodes.Add(node);
        return GraphValidator.Validate(graph).Select(problem => problem.Code + ":" + problem.Detail).ToList();
    }

    [Fact]
    public void A_number_is_in_range_as_the_fixture_says()
    {
        foreach (var row in Fixture().GetProperty("numbers").EnumerateArray())
        {
            var parameter = row.GetProperty("parameter").GetString()!;
            var found = Problems(row.GetProperty("action").GetString()!, parameter,
                JsonValue.Create(row.GetProperty("value").GetDouble()));

            Assert.Equal(!row.GetProperty("inRange").GetBoolean(), found.Contains(GraphProblemCode.BadNumber + ":" + parameter));
        }
    }

    [Fact]
    public void An_option_is_allowed_as_the_fixture_says()
    {
        foreach (var row in Fixture().GetProperty("options").EnumerateArray())
        {
            var parameter = row.GetProperty("parameter").GetString()!;
            var found = Problems(row.GetProperty("action").GetString()!, parameter,
                JsonValue.Create(row.GetProperty("value").GetString()!));

            Assert.Equal(!row.GetProperty("allowed").GetBoolean(), found.Contains(GraphProblemCode.BadOption + ":" + parameter));
        }
    }

    [Fact]
    public void Every_number_gets_the_range_its_own_limits_or_its_unit_give()
    {
        var units = Fixture().GetProperty("units");
        foreach (var action in ActionSemanticsCatalog.All)
        {
            foreach (var parameter in action.Parameters.Where(parameter => parameter.Shape == ActionValueShape.Number))
            {
                var unit = parameter.Unit?.ToString() ?? "default";
                var range = units.GetProperty(units.TryGetProperty(unit, out var named) ? unit : "default");
                var minimum = range.GetProperty("min").GetDecimal();
                var maximum = range.GetProperty("max").GetDecimal();

                Assert.Equal(parameter.Minimum ?? minimum, parameter.MinimumValue);
                Assert.Equal(parameter.Maximum ?? maximum, parameter.MaximumValue);
            }
        }
    }

    [Fact]
    public void A_number_written_as_an_expression_is_not_asked()
    {
        var found = Problems("control.delay", "ms", JsonNode.Parse("""{"name":"sys.mouseX"}""")!);

        Assert.DoesNotContain(GraphProblemCode.BadNumber + ":ms", found);
    }
}
