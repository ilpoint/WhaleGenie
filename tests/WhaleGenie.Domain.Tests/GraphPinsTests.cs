using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Models;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// The pin rules, read from the fixture the browser's own pin tests read, so the two sides cannot
/// drift: the parameters that carry a pin by default, and which results may flow into which
/// parameters.
/// </summary>
public class GraphPinsTests
{
    private static JsonElement Fixture() => JsonDocument.Parse(
        File.ReadAllText(RepoPaths.Path("webui", "tests", "fixtures", "graph", "pins.json"))).RootElement;

    [Fact]
    public void The_default_pins_are_the_ones_the_fixture_names()
    {
        foreach (var action in Fixture().GetProperty("defaultPins").EnumerateObject())
        {
            var semantics = ActionSemanticsCatalog.Find(action.Name);
            Assert.NotNull(semantics);

            var expected = action.Value.EnumerateArray().Select(name => name.GetString()!).ToList();
            var actual = semantics!.Parameters
                .Where(GraphPins.HasDefaultPin)
                .Select(parameter => parameter.Name)
                .ToList();
            Assert.Equal(expected, actual);
        }
    }

    [Fact]
    public void The_results_that_fit_a_parameter_are_the_ones_the_fixture_names()
    {
        foreach (var row in Fixture().GetProperty("fits").EnumerateArray())
        {
            var result = Enum.Parse<ValueKind>(row.GetProperty("result").GetString()!);
            var parameter = ActionSemanticsCatalog.Find(row.GetProperty("action").GetString()!)!
                .Parameter(row.GetProperty("parameter").GetString()!);
            Assert.NotNull(parameter);

            Assert.Equal(row.GetProperty("fits").GetBoolean(), GraphPins.TypesFit(result, parameter!));
        }
    }

    [Fact]
    public void The_catalogue_gives_a_default_pin_to_the_number_the_fixture_counts()
    {
        var count = ActionSemanticsCatalog.All
            .Where(action => !action.Hidden)
            .SelectMany(action => action.Parameters)
            .Count(GraphPins.HasDefaultPin);

        Assert.Equal(Fixture().GetProperty("defaultPinCount").GetInt32(), count);
    }

    [Fact]
    public void A_parameter_takes_a_return_when_any_result_of_the_catalogue_fits_it()
    {
        Assert.True(GraphPins.TakesAReturn(ActionSemanticsCatalog.Find("control.delay")!.Parameter("ms")!));
        Assert.False(GraphPins.TakesAReturn(ActionSemanticsCatalog.Find("control.repeat")!.Parameter("body")!));
        Assert.False(GraphPins.TakesAReturn(ActionSemanticsCatalog.Find("vision.findImage")!.Parameter("images")!));
        Assert.True(GraphPins.TakesAReturn(ActionSemanticsCatalog.Find("vision.findImage")!.Parameter("region")!));
    }
}
