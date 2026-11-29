using System;
using System.Collections.Generic;
using WhaleGenie.Core.Devices;
using WhaleGenie.Models;
using WhaleGenie.Runtime;

namespace WhaleGenie.Tests;

/// <summary>
/// Global key replacements sit in front of the trigger plan: they swallow the physical source and
/// send the target themselves, while a key the program sent is never replaced a second time.
/// </summary>
public class KeyReplacementTests
{
    [Fact]
    public void The_plan_keeps_only_enabled_rows_it_can_carry_out()
    {
        var plan = KeyReplacementPlan.From(
        [
            new ProjectKeyReplacement("B", "C"),
            new ProjectKeyReplacement("X", "Ctrl+Shift+S", Enabled: false),
            new ProjectKeyReplacement("Ctrl+A", "D"),
            new ProjectKeyReplacement("Y", "NotAKey"),
        ]);

        Assert.Equal(1, plan.Count);
        Assert.NotNull(plan.Match(Key("B")));
        Assert.Null(plan.Match(Key("X")));
        Assert.Null(plan.Match("Ctrl+A"));
        Assert.Null(plan.Match(Key("Y")));
    }

    [Fact]
    public void The_trigger_plan_carries_the_project_replacements_to_the_hook()
    {
        var triggers = new ProjectTriggers();
        triggers.KeyReplacements.Add(new ProjectKeyReplacement("B", "C"));

        var plan = TriggerPlan.From(triggers, [], string.Empty);

        Assert.Equal("C", Assert.Single(plan.KeyReplacements).Target);
    }

    [Fact]
    public void A_single_key_target_goes_down_and_up_with_the_source()
    {
        var input = new RecordingInput();
        var hook = new TestHook();
        using var service = Service(input, hook);
        service.PublishKeyReplacements([new ProjectKeyReplacement("B", "C")]);
        service.IsEnabled = true;

        var down = hook.Down("B");
        Assert.True(down.Suppress);
        Assert.Equal(["down C"], input.Done);

        // Auto-repeat is the physical source saying the same thing again. Windows does not repeat an
        // injected key by itself, so each repeat is forwarded as another target key-down; the target
        // stays held until the source is released.
        var repeat = hook.Down("B");
        Assert.True(repeat.Suppress);
        Assert.Equal(["down C", "down C"], input.Done);

        var up = hook.Up("B");
        Assert.True(up.Suppress);
        Assert.Equal(["down C", "down C", "up C"], input.Done);
    }

    [Fact]
    public void A_modifier_target_is_held_without_being_repeated()
    {
        var input = new RecordingInput();
        var hook = new TestHook();
        using var service = Service(input, hook);
        service.PublishKeyReplacements([new ProjectKeyReplacement("B", "Ctrl")]);
        service.IsEnabled = true;

        Assert.True(hook.Down("B").Suppress);
        Assert.True(hook.Down("B").Suppress);
        Assert.Equal(["down Ctrl"], input.Done);

        Assert.True(hook.Up("B").Suppress);
        Assert.Equal(["down Ctrl", "up Ctrl"], input.Done);
    }

    [Fact]
    public void A_chord_target_fires_once_and_the_release_sends_nothing()
    {
        var input = new RecordingInput();
        var hook = new TestHook();
        using var service = Service(input, hook);
        service.PublishKeyReplacements([new ProjectKeyReplacement("B", "Ctrl+Shift+S")]);
        service.IsEnabled = true;

        Assert.True(hook.Down("B").Suppress);
        Assert.True(hook.Down("B").Suppress);
        Assert.Equal(["hotkey Ctrl+Shift+S 0"], input.Done);

        Assert.True(hook.Up("B").Suppress);
        Assert.Single(input.Done);
    }

    [Fact]
    public void A_key_the_program_sent_is_not_replaced()
    {
        var input = new RecordingInput();
        var hook = new TestHook();
        using var service = Service(input, hook);
        service.PublishKeyReplacements([new ProjectKeyReplacement("B", "C")]);
        service.IsEnabled = true;

        var injected = hook.Down("B", injected: true);
        Assert.False(injected.Suppress);
        Assert.Empty(input.Done);
    }

    [Fact]
    public void Switching_the_system_off_releases_a_target_that_is_still_down()
    {
        var input = new RecordingInput();
        var hook = new TestHook();
        using var service = Service(input, hook);
        service.PublishKeyReplacements([new ProjectKeyReplacement("B", "C")]);
        service.IsEnabled = true;

        Assert.True(hook.Down("B").Suppress);
        Assert.Equal(["down C"], input.Done);

        service.IsEnabled = false;
        Assert.Equal(["down C", "up C"], input.Done);
    }

    [Fact]
    public void A_disabled_row_leaves_the_source_alone()
    {
        var input = new RecordingInput();
        var hook = new TestHook();
        using var service = Service(input, hook);
        service.PublishKeyReplacements([new ProjectKeyReplacement("B", "C", Enabled: false)]);
        service.IsEnabled = true;

        Assert.False(hook.Down("B").Suppress);
        Assert.Empty(input.Done);
    }

    private static MacroTriggerService Service(RecordingInput input, TestHook hook)
    {
        var devices = new ChecksDevices { Input = input, Hook = hook };
        var service = new MacroTriggerService(devices, new VariableSession(),
            new NoWindowEvents(), hook);
        service.Publish(TriggerPlan.Empty);
        return service;
    }

    private static HookKey Key(string name) => KeyNames.Resolve(name)!.Value;

    private sealed class TestHook : IInputHook
    {
        public event Action<KeyHookEvent>? KeyDown;

        public event Action<KeyHookEvent>? KeyUp;

        public event Action<MouseHookEvent>? MouseDown
        {
            add { }
            remove { }
        }

        public event Action<MouseHookEvent>? MouseUp
        {
            add { }
            remove { }
        }

        public event Action<MouseMovedHookEvent>? Moved
        {
            add { }
            remove { }
        }

        public event Action<MouseMovedRelativeHookEvent>? MovedRelative
        {
            add { }
            remove { }
        }

        public event Action<WheelHookEvent>? Wheel
        {
            add { }
            remove { }
        }

        public KeyHookEvent Down(string name, bool injected = false)
        {
            var raised = new KeyHookEvent(Key(name), injected);
            KeyDown?.Invoke(raised);
            return raised;
        }

        public KeyHookEvent Up(string name, bool injected = false)
        {
            var raised = new KeyHookEvent(Key(name), injected);
            KeyUp?.Invoke(raised);
            return raised;
        }
    }
}
