using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

/// <summary>The picker's question and answer for a graph parameter, without a desktop.</summary>
public class GraphPickTests
{
    private static ActionParameter Parameter(string action, string name)
        => ActionCatalog.Find(action)!.Parameters.Single(parameter => parameter.Name == name);

    [Fact]
    public void A_whole_value_with_a_picker_gets_one_and_a_row_table_does_not()
    {
        Assert.True(GraphPick.TryKind(Parameter("window.activate", "window"), out var window));
        Assert.Equal(GraphPickKind.Window, window);
        Assert.True(GraphPick.TryKind(Parameter("vision.waitColor", "color"), out var colour));
        Assert.Equal(GraphPickKind.Color, colour);
        Assert.True(GraphPick.TryKind(Parameter("uia.click", "uiSelector"), out var element));
        Assert.Equal(GraphPickKind.Element, element);
        Assert.True(GraphPick.TryKind(Parameter("browser.click", "pageSelector"), out var browser));
        Assert.Equal(GraphPickKind.Browser, browser);

        Assert.False(GraphPick.TryKind(Parameter("control.delay", "ms"), out _));
        Assert.False(GraphPick.TryKind(Parameter("vision.findImage", "region"), out _));
    }

    [Fact]
    public void The_question_carries_the_page_a_browser_element_is_picked_on()
    {
        var node = new JsonObject { ["url"] = "https://example.com", ["profile"] = "work", ["ms"] = 5 };

        var request = GraphPick.Request(GraphPickKind.Browser, node);

        Assert.Equal("https://example.com", request.Url);
        Assert.Equal("work", request.Profile);
        Assert.Equal(string.Empty, GraphPick.Request(GraphPickKind.Color, null).Url);
    }

    [Fact]
    public void A_picked_window_keeps_the_comparison_the_field_already_chose()
    {
        var current = new WindowRule("旧标题", "old", "cls", 7, WindowHow.Process, true, false, true).ToJson();
        var picked = new WindowRule("记事本", "notepad", "Notepad", 42).ToJson().ToJsonString();

        var value = GraphPick.Apply(GraphPickKind.Window, current,
            new GraphPickResult(true, string.Empty, string.Empty, "记事本", picked)) as JsonObject;

        Assert.Equal("记事本", value?["title"]?.GetValue<string>());
        Assert.Equal("notepad", value?["process"]?.GetValue<string>());
        Assert.Equal(WindowHow.Process, value?["how"]?.GetValue<string>());
        Assert.True(value?["caseSensitive"]?.GetValue<bool>());
        Assert.False(value?["trim"]?.GetValue<bool>());
        Assert.True(value?["multiline"]?.GetValue<bool>());
    }

    [Fact]
    public void A_colour_and_a_selector_are_written_as_the_text_they_are()
    {
        var colour = GraphPick.Apply(GraphPickKind.Color, null,
            new GraphPickResult(true, "#ff0000", string.Empty, string.Empty, string.Empty));

        Assert.True(PixelColor.TryParse(colour?.GetValue<string>(), out var read));
        Assert.Equal(255, read.R);
        Assert.Equal(0, read.G);
        Assert.Equal("#btn", GraphPick.Apply(GraphPickKind.Element, null,
            new GraphPickResult(true, string.Empty, "#btn", "记事本", string.Empty))?.GetValue<string>());
        Assert.Equal("css=.x", GraphPick.Apply(GraphPickKind.Browser, null,
            new GraphPickResult(true, string.Empty, "css=.x", string.Empty, string.Empty))?.GetValue<string>());
    }

    [Fact]
    public void Nothing_is_written_when_the_picker_was_dismissed_or_answered_nothing()
    {
        Assert.Null(GraphPick.Apply(GraphPickKind.Window, null, GraphPickResult.Cancelled));
        Assert.Null(GraphPick.Apply(GraphPickKind.Element, null,
            new GraphPickResult(true, string.Empty, string.Empty, "记事本", string.Empty)));
        Assert.Null(GraphPick.Apply(GraphPickKind.Window, null,
            new GraphPickResult(true, string.Empty, string.Empty, "记事本", "not a rule")));
        Assert.Null(GraphPick.Apply(GraphPickKind.Color, null,
            new GraphPickResult(true, "not a colour", string.Empty, string.Empty, string.Empty)));
    }
}
