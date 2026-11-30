using System.Linq;
using WhaleGenie.Core.Devices;
using WhaleGenie.Editing;
using WhaleGenie.Models;
using Xunit;

namespace WhaleGenie.Tests;

public class TriggerPlacementTests
{
    [Fact]
    public void Setting_a_window_rule_to_process_survives_the_other_rule_fields()
    {
        var workspace = new ProjectWorkspace();
        workspace.AddMacro(new MacroItem { Name = "window" });
        var session = HeadlessEditorSession.Open(workspace, "window");
        session.AddTrigger("Window");
        var trigger = Assert.Single(session.Snapshot().Triggers);

        session.SetTriggerWindow(trigger.Id, "how", "process");
        session.SetTriggerWindow(trigger.Id, "process", "notepad");
        session.SetTriggerWindow(trigger.Id, "title", "Notepad");

        var changed = Assert.Single(session.Snapshot().Triggers);
        Assert.Equal("process", changed.WindowHow);
        Assert.Equal("notepad", changed.WindowProcess);
        Assert.Equal("Notepad", changed.WindowTitle);
    }

    [Fact]
    public void Wheel_and_window_loop_settings_round_trip_through_trigger_json()
    {
        var wheel = new WheelSpec(WheelScene.GlobalKey, WheelRing.Outer, 3);
        Assert.Equal(wheel, TriggerSpecJson.FromJson(TriggerSpecJson.ToJson(wheel), "wheel"));

        var window = new WindowSpec(new WindowRule(Title: "Notepad"),
            WindowChangeKind.Appeared, false, MacroLoop.Hold);
        var read = Assert.IsType<WindowSpec>(TriggerSpecJson.FromJson(
            TriggerSpecJson.ToJson(window), "window"));
        Assert.Equal(MacroLoop.Hold, read.Loop);
    }

    [Fact]
    public void Menu_and_wheel_entries_append_in_order_and_save_to_their_surfaces()
    {
        var workspace = new ProjectWorkspace();
        workspace.AddMacro(new MacroItem { Name = "actions" });
        var session = HeadlessEditorSession.Open(workspace, "actions");

        session.AddTrigger("Menu");
        session.AddTrigger("Menu");
        session.AddTrigger("Wheel");
        var triggers = session.Snapshot().Triggers;

        Assert.Equal(["Menu", "Menu", "Wheel"], triggers.Select(trigger => trigger.Kind));
        Assert.False(triggers[^1].HasLoop);
        Assert.True(triggers[^1].Enabled);

        session.Save();

        var cells = workspace.Triggers.Entries
            .Where(entry => entry.Spec is MenuSpec)
            .Select(entry => (MenuSpec)entry.Spec)
            .OrderBy(spec => spec.Row * ProjectTriggers.MenuColumns + spec.Column)
            .Select(spec => (spec.Row, spec.Column));
        Assert.Equal([(0, 0), (0, 1)], cells);
        Assert.Equal("actions", workspace.Triggers.Wheel.Global.Inner[0].Macro);

        var reopened = HeadlessEditorSession.Open(workspace, "actions");
        Assert.Contains(reopened.Snapshot().Triggers, trigger => trigger.Kind == "Wheel");

        session.RemoveTrigger(triggers[^1].Id);
        session.Save();
        Assert.True(workspace.Triggers.Wheel.Global.Inner[0].IsEmpty);
    }

    [Fact]
    public void A_window_entry_can_use_the_loop_modes()
    {
        var workspace = new ProjectWorkspace();
        workspace.AddMacro(new MacroItem { Name = "window" });
        var session = HeadlessEditorSession.Open(workspace, "window");

        session.AddTrigger("Window");
        var trigger = Assert.Single(session.Snapshot().Triggers);
        Assert.True(trigger.HasLoop);

        session.SetTriggerLoop(trigger.Id, "Hold");
        Assert.Equal("Hold", Assert.Single(session.Snapshot().Triggers).Loop);
    }
}
