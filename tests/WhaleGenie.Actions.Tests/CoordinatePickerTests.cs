using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

public class CoordinatePickerTests
{
    [Fact]
    public void Picking_a_point_clears_the_record_beside_it()
    {
        var form = new AddActionViewModel(ActionCatalog.Definitions, [], []);
        form.SelectAction("input.mouseMove");
        var place = form.Parameters.Single(parameter => parameter.Definition.Name == "place");
        place.Text = "a recorded point";

        Assert.True(form.ApplyCursorPosition(100, 200));

        Assert.Equal(string.Empty, place.Text);
    }
}
