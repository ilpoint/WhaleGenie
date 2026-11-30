using System.Linq;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Core.Tests;

public class ActionSemanticsTimeoutTests
{
    [Theory]
    [InlineData("process.waitFor", 30000)]
    [InlineData("window.waitFor", 30000)]
    [InlineData("browser.goTo", 30000)]
    [InlineData("browser.waitForLoad", 30000)]
    public void A_cold_start_has_time_to_finish(string key, int milliseconds)
        => Assert.Equal(milliseconds, ActionSemanticsCatalog.Find(key)!.StepTimeoutMs);

    [Theory]
    [InlineData("script.pip", 600000)]
    [InlineData("script.nuget", 600000)]
    [InlineData("file.copy", 600000)]
    [InlineData("file.unzip", 600000)]
    [InlineData("file.zip", 600000)]
    [InlineData("browser.switchTab", 5000)]
    public void A_waiting_action_names_the_step_timeout_it_uses(string key, int milliseconds)
    {
        var action = ActionSemanticsCatalog.Find(key)!;

        Assert.True(action.Waits);
        Assert.Equal(ActionTimeoutSource.Step, action.TimeoutSource);
        Assert.Equal(milliseconds, action.StepTimeoutMs);
    }

    [Fact]
    public void A_browser_wait_declares_the_device_fallback_its_form_must_not_hide()
    {
        Assert.Equal(30000, ActionSemanticsCatalog.Find("browser.goTo")!.TimeoutFallbackMs);
        Assert.Equal(5000, ActionSemanticsCatalog.Find("browser.switchTab")!.TimeoutFallbackMs);
        Assert.Equal(0, ActionSemanticsCatalog.Find("browser.open")!.TimeoutFallbackMs);
    }

    [Fact]
    public void A_gamepad_hold_uses_the_engines_shortest_press()
    {
        var hold = ActionSemanticsCatalog.Find("gamepad.button")!.Parameter("holdMs")!;

        Assert.Equal(50m, hold.Minimum);
        Assert.Equal(ActionEmptyMeans.Unset, hold.EmptyMeans);
    }

    [Fact]
    public void A_waited_url_has_the_three_comparison_switches()
    {
        var action = ActionSemanticsCatalog.Find("browser.waitForUrl")!;

        Assert.Equal(["caseSensitive", "trim", "multiline"],
            action.Parameters.Where(parameter => parameter.Name is "caseSensitive" or "trim" or "multiline")
                .Select(parameter => parameter.Name).ToArray());
    }
}
