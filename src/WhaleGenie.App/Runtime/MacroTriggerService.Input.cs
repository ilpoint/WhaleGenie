using System;
using System.Collections.Generic;
using WhaleGenie.Core.Devices;
using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

// Keys, the mouse and the wheel, from the hook thread. Nothing here touches an interface object.
public sealed partial class MacroTriggerService
{
    private readonly object _replacementGate = new();
    private readonly Dictionary<string, ProjectKeyReplacement> _activeReplacements =
        new(StringComparer.OrdinalIgnoreCase);
    private KeyReplacementPlan _keyReplacements = KeyReplacementPlan.Empty;

    /// <summary>
    /// Hands over the project replacements. The hook reads this snapshot rather than the project
    /// file, so a key held while the list changes still releases the target it pressed.
    /// </summary>
    public void PublishKeyReplacements(IEnumerable<ProjectKeyReplacement>? replacements)
    {
        lock (_replacementGate)
        {
            _keyReplacements = KeyReplacementPlan.From(replacements);
        }
    }

    private void OnKeyDown(KeyHookEvent e)
    {
        RunGuarded("hook.keydown", () =>
        {
            if (!Listening)
            {
                return;
            }

            var name = KeyNames.Name(e.Key, sided: true);
            if (name.Length == 0)
            {
                return;
            }

            // A replacement is a property of the keyboard, not a trigger: it stays in force while
            // a macro is running as long as the system switch is on. The injected target is marked
            // by the input gate and is not matched again here.
            if (PressReplacement(e, name))
            {
                e.Suppress = true;
                return;
            }

            if (MacroTriggerGate.IsOpen)
            {
                return;
            }

            if (!e.Injected && _hub.Menu(name))
            {
                e.Suppress = true;
                MenuRequested?.Invoke();
                return;
            }

            if (!e.Injected && _hub.Hotstring(DateTime.Now, e))
            {
                return;
            }

            Answer(e.Key, pressed: true);
        });
    }

    private void OnKeyUp(KeyHookEvent e)
    {
        RunGuarded("hook.keyup", () =>
        {
            if (!Listening)
            {
                return;
            }

            var name = KeyNames.Name(e.Key, sided: true);
            if (name.Length > 0 && ReleaseReplacement(e, name))
            {
                e.Suppress = true;
                return;
            }

            if (!MacroTriggerGate.IsOpen)
            {
                Answer(e.Key, pressed: false);
            }
        });
    }

    private bool PressReplacement(KeyHookEvent e, string name)
    {
        if (e.Injected)
        {
            return false;
        }

        ProjectKeyReplacement? replacement = null;
        ProjectKeyReplacement? repeated = null;
        lock (_replacementGate)
        {
            if (_activeReplacements.TryGetValue(name, out var active))
            {
                repeated = active;
            }
            else
            {
                replacement = _keyReplacements.Match(e.Key);
                if (replacement is null)
                {
                    return false;
                }

                _activeReplacements[name] = replacement;
            }
        }

        // The source stays swallowed even if the target cannot be sent; leaking it would hand the
        // program both the original key and half a replacement.
        e.Suppress = true;

        if (repeated is not null)
        {
            InjectReplacementRepeat(repeated);
            return true;
        }

        if (replacement is not null)
        {
            InjectReplacementDown(replacement);
        }

        return true;
    }

    private bool ReleaseReplacement(KeyHookEvent e, string name)
    {
        if (e.Injected)
        {
            return false;
        }

        ProjectKeyReplacement? replacement;
        lock (_replacementGate)
        {
            if (!_activeReplacements.Remove(name, out replacement))
            {
                return false;
            }
        }

        e.Suppress = true;

        if (!replacement.Target.Contains('+'))
        {
            _devices.Input.KeyUp(replacement.Target.Trim());
        }

        return true;
    }

    private void InjectReplacementDown(ProjectKeyReplacement replacement)
    {
        var target = replacement.Target.Trim();
        if (target.Contains('+'))
        {
            _devices.Input.Hotkey(
                [.. target.Split('+', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)],
                0);
            return;
        }

        _devices.Input.KeyDown(target);
    }

    /// <summary>
    /// Windows does not repeat a key a program injected; the physical keyboard repeats the source,
    /// and the hook forwards each repeat to the target. Modifiers do not repeat, and a chord is one
    /// tap rather than a held key.
    /// </summary>
    private void InjectReplacementRepeat(ProjectKeyReplacement replacement)
    {
        var target = replacement.Target.Trim();
        if (target.Contains('+') || IsModifier(target))
        {
            return;
        }

        _devices.Input.KeyDown(target);
    }

    private static bool IsModifier(string key) => KeyNames.ResolveCode(key) is
        HookCode.LeftControl or HookCode.RightControl or HookCode.LeftShift
        or HookCode.RightShift or HookCode.LeftAlt or HookCode.RightAlt
        or HookCode.LeftMeta or HookCode.RightMeta;

    private void ClearReplacements()
    {
        List<ProjectKeyReplacement> active;
        lock (_replacementGate)
        {
            active = [.. _activeReplacements.Values];
            _activeReplacements.Clear();
        }

        foreach (var replacement in active)
        {
            if (replacement.Target.Contains('+'))
            {
                continue;
            }

            try
            {
                _devices.Input.KeyUp(replacement.Target.Trim());
            }
            catch (Exception error)
            {
                // Switching the system off must not leave the program half off because a key that
                // was injected can no longer be released.
                AppDiagnostics.Record("trigger.replacement-release", error);
            }
        }
    }

    /// <summary>
    /// A key the hook has seen, answered the way a bound key is answered. Called by the hook's own
    /// two handlers, and by the checks, which need an answer to arrive when they say so rather than
    /// when a keyboard is pressed.
    /// </summary>
    internal void Answer(HookKey key, bool pressed)
    {
        // Bound keys carry their side, so the right Shift and the left one are told apart.
        var name = KeyNames.Name(key, sided: true);
        if (name.Length == 0)
        {
            return;
        }

        // The held keys are what a combination is answered from, so a press is written down before
        // anything is asked and a release is forgotten before it is. A press of a key that is
        // already down is the repeat Windows sends while the key is held, not a new press.
        var repeat = false;
        if (pressed)
        {
            repeat = !_hub.Hold(name);
            if (ResetsTyped(name))
            {
                _hub.ResetTyped();
            }
        }
        else
        {
            _hub.Release(name);
        }

        // A key WhaleGenie is sending itself is its own output, not the person asking for
        // something. The held state above still moves, so a combination sees what is down; only
        // the trigger is kept from answering it.
        if (WhaleGenieInputGate.RecentlySent(name))
        {
            return;
        }

        // A held key keeps sending KeyDown. Only the first is the person pressing it: the repeats
        // must not start a macro again, nor toggle a running one off, while the key stays down.
        if (repeat)
        {
            return;
        }

        _hub.Key(DateTime.Now, name, pressed);
    }

    /// <summary>A mouse button answers a macro the same way a key does.</summary>
    private void OnMouseDown(MouseHookEvent e)
    {
        RunGuarded("hook.mousedown", () =>
        {
            if (!Listening || MacroTriggerGate.IsOpen)
            {
                return;
            }

            var button = KeyNames.MouseName(e.Button);
            if (button.Length == 0)
            {
                return;
            }

            _hub.Hold(button);
            if (MouseButtonResetsHotstring(e.Button))
            {
                _hub.ResetTyped();
            }

            if ((e.Button is HookMouseButton.Middle
                    or HookMouseButton.Back or HookMouseButton.Forward)
                && _hub.Menu(button))
            {
                e.Suppress = true;
                MenuRequested?.Invoke();
                return;
            }

            if (WhaleGenieInputGate.RecentlySent(button))
            {
                return;
            }

            _hub.Key(DateTime.Now, button, pressed: true);
        });
    }

    private void OnMouseUp(MouseHookEvent e)
    {
        RunGuarded("hook.mouseup", () =>
        {
            if (!Listening || MacroTriggerGate.IsOpen)
            {
                return;
            }

            var button = KeyNames.MouseName(e.Button);
            if (button.Length == 0)
            {
                return;
            }

            _hub.Release(button);

            if (WhaleGenieInputGate.RecentlySent(button))
            {
                return;
            }

            _hub.Key(DateTime.Now, button, pressed: false);
        });
    }

    /// <summary>
    /// A wheel notch has no "down" state, so it counts as a press that is let go again straight
    /// away. A trigger bound to a wheel fires once per notch, the way a key press does.
    /// </summary>
    private void OnWheel(WheelHookEvent e)
    {
        RunGuarded("hook.wheel", () =>
        {
            if (!Listening || MacroTriggerGate.IsOpen)
            {
                return;
            }

            var notch = KeyNames.WheelName(e.Axis, e.Rotation);
            if (WhaleGenieInputGate.RecentlySent(notch))
            {
                return;
            }

            var now = DateTime.Now;
            _hub.Key(now, notch, pressed: true);
            _hub.Key(now, notch, pressed: false);
        });
    }

    /// <summary>A key that ends a word, so the next character cannot continue the typed string.</summary>
    private static bool ResetsTyped(string name)
        => name is "Esc" or "Escape" or "Left" or "Right" or "Up" or "Down"
            or "左" or "右" or "上" or "下"
            or "Home" or "End" or "PageUp" or "PageDown";

    internal static bool MouseButtonResetsHotstring(HookMouseButton button)
        => button is HookMouseButton.Left or HookMouseButton.Right;
}
