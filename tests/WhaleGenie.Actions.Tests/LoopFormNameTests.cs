using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

/// <summary>
/// A new loop reserves its own variable name against every loop in the macro. That is what makes
/// the name safe when the step is later moved among loops: the form decides once, the drag does not
/// rewrite a body that already reads the name.
/// </summary>
public class LoopFormNameTests
{
    [Fact]
    public void A_counting_loop_at_the_root_avoids_a_name_used_inside_a_loop()
    {
        Ui.Run(() =>
        {
            var form = Open("control.for", "i");
            Assert.Equal("i2", Current(form, "name"));

            var another = Open("control.for", "I");
            Assert.Equal("i2", Current(another, "name"));
        });
    }

    [Fact]
    public void A_for_each_reserves_its_item_name_the_same_way()
    {
        Ui.Run(() =>
        {
            var form = Open("control.forEach", "item");
            Assert.Equal("item2", Current(form, "itemVariable"));
        });
    }

    [Fact]
    public void A_macro_without_loops_keeps_the_catalogue_names()
    {
        Ui.Run(() =>
        {
            Assert.Equal("i", Current(Open("control.for"), "name"));
            Assert.Equal("item", Current(Open("control.forEach"), "itemVariable"));
        });
    }

    private static AddActionViewModel Open(string key, params string[] loopNames)
    {
        var form = new AddActionViewModel(ActionCatalog.Definitions, [], [],
            newStepId: "step-test", loopNames: loopNames);
        form.SelectAction(key);
        return form;
    }

    private static string Current(AddActionViewModel form, string parameter)
        => form.Parameters.First(field => field.Definition.Name == parameter).CurrentText;
}
