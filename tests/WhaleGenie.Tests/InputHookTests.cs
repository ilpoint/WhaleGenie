using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Models;
using WhaleGenie.Platform.Windows;
using WhaleGenie.Runtime;

namespace WhaleGenie.Tests;

/// <summary>
/// The keyboard and the mouse reach this project as the engine's own events and as nothing else.
/// Two things are worth pinning down: no name from the library behind the hook may appear here,
/// and a bound key has to be answered from those events — including the rule that a key WhaleGenie
/// sent itself is its own output rather than the user asking for something.
/// </summary>
public class InputHookTests
{
    [Fact]
    public void The_interface_never_names_the_library_the_hook_comes_from()
    {
        // The interface asks the engine for the keyboard and the mouse, so which library reads them
        // is the engine's business. A name from that library reaching this project is what the two
        // were entangled by before: the interface would have to be changed whenever it changed.
        var offenders = Directory
            .EnumerateFiles(RepoPaths.Source("WhaleGenie"), "*.*", SearchOption.AllDirectories)
            .Where(path => path.EndsWith(".cs", StringComparison.OrdinalIgnoreCase)
                           || path.EndsWith(".axaml", StringComparison.OrdinalIgnoreCase))
            .Where(Said)
            .Select(path => Path.GetRelativePath(RepoPaths.Root, path))
            .ToList();

        Assert.Empty(offenders);
    }

    [Fact]
    public void A_bound_key_is_answered_and_a_key_this_program_sent_is_not()
    {
        Ui.RunAsync(async () =>
        {
            var macro = new MacroItem { Name = "按键触发的" };

            // Long enough that the run is still going when it is asked about: starting happens on a
            // thread of its own.
            macro.Steps.Add(new MacroStep
            {
                Type = "control.delay",
                Parameters =
                [
                    new StepParameter
                    {
                        Name = "ms",
                        Kind = ActionParameterKind.Number,
                        Written = Formula.Number(800),
                    },
                ],
            });

            var hook = new FakeInputHook();
            using var service = new MacroTriggerService(
                NullDeviceLayer.Instance, new VariableSession(), new NoWindowEvents(), hook);
            service.Publish(TriggerPlans.For(macro, new KeySpec("F6")));

            service.IsEnabled = true;

            // The hook handed in is where every key comes from, so a service that is switched on has
            // to be listening to it.
            Assert.True(hook.Watched, "the service did not listen to the hook it was handed");

            // Pressing the bound key starts the macro. The press is handed in the way the hook's own
            // handler hands one in rather than by raising the event: a dialog window left open by
            // another check holds the triggers back for the rest of the run, and that rule has
            // nothing to do with this one.
            service.Answer(Key("F6"), pressed: true);
            Assert.True(await Started(service, macro), "the bound key did not start its macro");

            service.StopAll();

            // Let go before the same key is tried again, so the second one is a first press and the
            // only thing that can keep it from answering is that the program sent it itself.
            service.Answer(Key("F6"), pressed: false);

            // The same key, a moment after this program sent it itself, is its own output: a macro
            // that presses the very key another macro waits for must not set it off.
            WhaleGenieInputGate.Note("F6");
            service.Answer(Key("F6"), pressed: true);
            await Task.Delay(200);
            Assert.False(service.IsRunning(macro.Name));

            // Switching the system off lets the hook go again.
            service.IsEnabled = false;
            Assert.False(hook.Watched);

            return true;
        });
    }

    [Fact]
    public void A_combination_binding_answers_only_while_its_modifiers_are_down()
    {
        Ui.RunAsync(async () =>
        {
            var macro = new MacroItem { Name = "组合键触发的" };

            macro.Steps.Add(new MacroStep
            {
                Type = "control.delay",
                Parameters =
                [
                    new StepParameter
                    {
                        Name = "ms",
                        Kind = ActionParameterKind.Number,
                        Written = Formula.Number(800),
                    },
                ],
            });

            var hook = new FakeInputHook();
            using var service = new MacroTriggerService(
                NullDeviceLayer.Instance, new VariableSession(), new NoWindowEvents(), hook);
            service.Publish(TriggerPlans.For(macro, new KeySpec("Ctrl+Shift+S")));

            service.IsEnabled = true;

            // The last key on its own is not the combination.
            service.Answer(Key("S"), pressed: true);
            await Task.Delay(200);
            Assert.False(service.IsRunning(macro.Name));
            service.Answer(Key("S"), pressed: false);

            // With the modifiers down it is, and which side of each was pressed does not matter:
            // a combination writes its modifiers without a side.
            service.Answer(Key("左Ctrl"), pressed: true);
            service.Answer(Key("右Shift"), pressed: true);
            service.Answer(Key("S"), pressed: true);

            Assert.True(await Started(service, macro), "the combination did not start its macro");

            service.Answer(Key("S"), pressed: false);
            service.Answer(Key("右Shift"), pressed: false);
            service.Answer(Key("左Ctrl"), pressed: false);
            service.StopAll();
            return true;
        });
    }

    /// <summary>
    /// A key held down sends a KeyDown over and over. Those are one press, not many: a macro that
    /// repeats "on press" must not be started again each time the keyboard repeats the key.
    /// </summary>
    [Fact]
    public void A_held_key_does_not_start_its_press_macro_again()
    {
        Ui.RunAsync(async () =>
        {
            var macro = SlowMacro("按住只跑一次的");

            var hook = new FakeInputHook();
            using var service = new MacroTriggerService(
                NullDeviceLayer.Instance, new VariableSession(), new NoWindowEvents(), hook);
            service.Publish(TriggerPlans.For(macro, new KeySpec("F6", MacroLoop.Press)));
            service.IsEnabled = true;

            // The first press starts it. Stopping it by hand leaves the key down: the macro has
            // finished while the person still holds the key.
            service.Answer(Key("F6"), pressed: true);
            Assert.True(await Started(service, macro), "the first press did not start the macro");
            service.Stop(macro.Name);
            await Stopped(service, macro);

            // The keyboard now repeats the KeyDown while the key stays down. It is the same press,
            // so it must not start the macro again.
            service.Answer(Key("F6"), pressed: true);

            Assert.False(service.IsRunning(macro.Name),
                "holding the key started its macro again");

            service.Answer(Key("F6"), pressed: false);
            service.StopAll();
            return true;
        });
    }

    /// <summary>
    /// The same rule for a toggle: the repeated key-down of a held key is not a second press, so a
    /// running toggle macro is not switched off by the very key that turned it on.
    /// </summary>
    [Fact]
    public void A_held_toggle_key_does_not_switch_its_macro_off()
    {
        Ui.RunAsync(async () =>
        {
            var macro = SlowMacro("按住不关的");

            var hook = new FakeInputHook();
            using var service = new MacroTriggerService(
                NullDeviceLayer.Instance, new VariableSession(), new NoWindowEvents(), hook);
            service.Publish(TriggerPlans.For(macro, new KeySpec("F6", MacroLoop.Toggle)));
            service.IsEnabled = true;

            service.Answer(Key("F6"), pressed: true);
            Assert.True(await Started(service, macro), "the toggle press did not start the macro");

            // The key is still down and Windows repeats its KeyDown; that is not a second press.
            service.Answer(Key("F6"), pressed: true);

            Assert.True(service.IsRunning(macro.Name),
                "holding the toggle key switched its own macro off");

            service.Answer(Key("F6"), pressed: false);
            service.StopAll();
            return true;
        });
    }

    /// <summary>A macro that runs long enough to still be running when it is asked about.</summary>
    private static MacroItem SlowMacro(string name)
    {
        var macro = new MacroItem { Name = name };
        macro.Steps.Add(new MacroStep
        {
            Type = "control.delay",
            Parameters =
            [
                new StepParameter
                {
                    Name = "ms",
                    Kind = ActionParameterKind.Number,
                    Written = Formula.Number(800),
                },
            ],
        });
        return macro;
    }

    /// <summary>True when a file under the interface project carries the library's name.</summary>
    private static bool Said(string path)
    {
        // The build's own folders are not the interface's own source.
        var folder = Path.GetDirectoryName(path) ?? string.Empty;
        if (folder.Contains($"{Path.DirectorySeparatorChar}obj", StringComparison.OrdinalIgnoreCase)
            || folder.Contains($"{Path.DirectorySeparatorChar}bin", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        return File.ReadAllText(path).Contains("SharpHook", StringComparison.Ordinal);
    }

    private static HookKey Key(string name) => KeyNames.Resolve(name)!.Value;

    /// <summary>Waits for a macro that was started on a thread of its own to be reported as running.</summary>
    private static async Task<bool> Started(MacroTriggerService service, MacroItem macro)
    {
        for (var waited = 0; waited < 2000; waited += 20)
        {
            if (service.IsRunning(macro.Name))
            {
                return true;
            }

            await Task.Delay(20);
        }

        return false;
    }

    /// <summary>Waits for a macro to stop being reported as running.</summary>
    private static async Task Stopped(MacroTriggerService service, MacroItem macro)
    {
        for (var waited = 0; waited < 2000; waited += 20)
        {
            if (!service.IsRunning(macro.Name))
            {
                return;
            }

            await Task.Delay(20);
        }
    }

    /// <summary>
    /// A hook with no keyboard behind it, which is what lets the triggers be checked without a
    /// desktop: the keys are handed in by the check rather than by a keyboard.
    /// </summary>
    /// <remarks>
    /// Only the keys are handed out, because that is what the check above drives. The other five
    /// events are there because the interface says every hook has them: they take a subscription and
    /// drop it, and a check that wants one of them turns it into an event of its own.
    /// </remarks>
    private sealed class FakeInputHook : IInputHook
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

        /// <summary>True while something is listening for keys, which is what being switched on does.</summary>
        public bool Watched => KeyDown is not null || KeyUp is not null;
    }
}
