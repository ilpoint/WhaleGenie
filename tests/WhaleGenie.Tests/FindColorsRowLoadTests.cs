using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

/// <summary>
/// A saved multi-colour pattern must come back as rows, not as an opaque array. The look picker
/// reads those rows to bring the existing places into the overlay.
/// </summary>
public class FindColorsRowLoadTests
{
    [Fact]
    public void Saved_colour_points_are_loaded_as_colour_point_rows()
    {
        var json = JsonNode.Parse("""
            {
              "type": "vision.findColors",
              "id": "step",
              "params": {
                "points": [
                  { "dx": 0, "dy": 0, "colour": "#000000", "mustNot": false, "tolerance": "" }
                ]
              }
            }
            """)!.AsObject();

        var step = MacroStep.FromJson(json);
        var points = step.Parameters.Single(parameter => parameter.Name == "points");
        Assert.Equal(ActionParameterKind.ColourPoints, points.Kind);
        Assert.Single(points.Rows);

        var form = new AddActionViewModel(ActionCatalog.PlaceableActions);
        form.LoadFrom(step);
        var pointsField = form.Parameters.Single(parameter => parameter.Definition.Name == "points");
        Assert.Single(pointsField.ColourPointRows);
    }
}
