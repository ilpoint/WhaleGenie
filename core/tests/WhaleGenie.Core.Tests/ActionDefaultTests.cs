using System.Linq;
using WhaleGenie.Core.Execution;
using Xunit;

namespace WhaleGenie.Core.Tests;

/// <summary>
/// The pacing defaults are the first values a person sees in the form, so a silent change here
/// changes how every freshly added action feels. These are the decisions the catalogue carries.
/// </summary>
public class ActionDefaultTests
{
    [Theory]
    [InlineData("control.repeat", "intervalMs", "10")]
    [InlineData("input.keyPress", "intervalMs", "100")]
    [InlineData("input.hotkey", "intervalMs", "100")]
    [InlineData("input.mouseClick", "holdMs", "50")]
    [InlineData("input.mouseClick", "intervalMs", "100")]
    [InlineData("input.mouseDoubleClick", "intervalMs", "200")]
    [InlineData("input.mouseScroll", "smoothMs", "200")]
    [InlineData("input.mouseScroll", "intervalMs", "120")]
    [InlineData("input.mouseDrag", "settleMs", "100")]
    [InlineData("gamepad.button", "intervalMs", "100")]
    [InlineData("browser.fill", "keyIntervalMs", "30")]
    public void A_pacing_default_leaves_the_machine_time_to_answer(
        string actionKey, string parameterName, string expected)
    {
        var action = ActionSemanticsCatalog.Find(actionKey);
        Assert.NotNull(action);
        var parameter = action.Parameters.SingleOrDefault(candidate => candidate.Name == parameterName);
        Assert.NotNull(parameter);
        Assert.Equal(expected, parameter.DefaultValue);
    }
}
