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
/// When a parameter is asked for, read from the fixture the browser's own tests read, so the two
/// sides cannot drift; and the rule the action form draws by is the one the catalogue declares.
/// </summary>
public class GraphApplicabilityTests
{
    private static JsonElement Fixture() => JsonDocument.Parse(
        File.ReadAllText(RepoPaths.Path("webui", "tests", "fixtures", "graph", "conditions.json"))).RootElement;

    [Fact]
    public void A_parameter_applies_as_the_fixture_says()
    {
        foreach (var row in Fixture().GetProperty("cases").EnumerateArray())
        {
            var action = row.GetProperty("action").GetString()!;
            var name = row.GetProperty("parameter").GetString()!;
            var parameter = ActionSemanticsCatalog.Find(action)!.Parameter(name);
            Assert.NotNull(parameter);

            var node = new GraphNode
            {
                Id = "n",
                Type = action,
                Parameters = JsonNode.Parse(row.GetProperty("controls").GetRawText())!.AsObject(),
            };

            Assert.Equal(row.GetProperty("applies").GetBoolean(), GraphApplicability.Applies(parameter!, node));
        }
    }

    [Fact]
    public void The_catalogue_has_as_many_required_conditional_parameters_as_the_fixture_counts()
    {
        var count = ActionSemanticsCatalog.All
            .SelectMany(action => action.Parameters)
            .Count(parameter => parameter.Required && parameter.Conditional);

        Assert.Equal(Fixture().GetProperty("requiredConditionalCount").GetInt32(), count);
    }

    [Fact]
    public void A_parameter_that_names_no_answer_applies_whatever_the_control_says()
    {
        var any = new ActionParameterSemantics { Name = "x", Conditional = true, AppliesWhen = "mode" };
        var plain = new ActionParameterSemantics { Name = "x" };
        var answered = new GraphNode { Type = "a", Parameters = new JsonObject { ["mode"] = "anything" } };

        Assert.True(GraphApplicability.Applies(any, new GraphNode { Type = "a" }));
        Assert.True(GraphApplicability.Applies(any, answered));
        Assert.True(GraphApplicability.Applies(plain, new GraphNode { Type = "a" }));
    }

    [Fact]
    public void Every_required_parameter_the_form_makes_conditional_is_conditional_in_the_catalogue()
    {
        var disagreeing = new List<string>();
        foreach (var action in ActionSemanticsCatalog.All)
        {
            var shown = ActionCatalog.Find(action.Key);
            foreach (var parameter in action.Parameters.Where(parameter => parameter.Required))
            {
                var field = shown?.Parameters.FirstOrDefault(candidate => candidate.Name == parameter.Name);
                if (field is null || field.AppliesWhen.Length == 0)
                {
                    continue;
                }

                if (!parameter.Conditional
                    || parameter.AppliesWhen != field.AppliesWhen
                    || !Same(parameter.AppliesWhenValues, field.AppliesWhenValues)
                    || parameter.AppliesWhenAlso != field.AppliesWhenAlso
                    || !Same(parameter.AppliesWhenAlsoValues, field.AppliesWhenAlsoValues))
                {
                    disagreeing.Add($"{action.Key}.{parameter.Name}");
                }
            }
        }

        Assert.Empty(disagreeing);
    }

    private static bool Same(IReadOnlyList<string> left, IReadOnlyList<string> right)
        => left.SequenceEqual(right, StringComparer.Ordinal);
}
