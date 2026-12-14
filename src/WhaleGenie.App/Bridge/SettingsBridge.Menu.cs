using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Bridge;

// The menu launcher and the window rules behind the lower menu region.
internal sealed partial class SettingsBridge
{
    private string _menuPreviewRule = "default";
    private bool _menuPreviewBlocked;

    private void RegisterMenu(IBridgeDispatcher server)
    {
        server.Register("settings.menu.capture", CaptureMenuLauncher);
        server.Register("settings.menu.clear", _ => Task.FromResult<object?>(ClearMenuLauncher()));
        server.Register("settings.menu.rule.add", AddMenuRule);
        server.Register("settings.menu.rule.edit", EditMenuRule);
        server.Register("settings.menu.rule.remove", RemoveMenuRule);
        server.Register("settings.menu.rule.move", MoveMenuRule);
        server.Register("settings.menu.rule.moveTo", MoveMenuRuleTo);
        server.Register("settings.menu.preview", PreviewMenuRule);
        server.Register("settings.menu.rememberPin", RememberMenuPin);
        server.Register("settings.menu.onlyInPrograms", OnlyInPrograms);
    }

    private SettingsMenuState MenuState()
    {
        var preview = MenuPreview();
        return new SettingsMenuState(
            _settings.MenuLauncher,
            _settings.MenuLauncherDisplay,
            _settings.MenuLauncherStatus,
            _settings.MenuLauncherMiddle,
            _settings.MenuLauncherCustom,
            _settings.MenuRuleProblem,
            [.. _settings.MenuRules.Select(row => new SettingsMenuRule(
                row.GroupKey,
                row.Summary,
                row.IsDefault,
                row.IsBlocked,
                RuleDto(row.Rule)))],
            preview.Key,
            preview.Pages,
            _settings.RememberMenuPin,
            _settings.MenuOnlyInPrograms,
            preview.Blocked);
    }

    private Task<object?> RememberMenuPin(JsonElement parameters)
    {
        var remember = parameters.TryGetProperty("remember", out var given)
            && given.ValueKind == JsonValueKind.True;
        _settings.SetRememberMenuPin(remember);
        Changed();
        return Task.FromResult<object?>(State());
    }

    private Task<object?> OnlyInPrograms(JsonElement parameters)
    {
        var only = parameters.TryGetProperty("only", out var given)
            && given.ValueKind == JsonValueKind.True;
        _settings.SetMenuOnlyInPrograms(only);
        Changed();
        return Task.FromResult<object?>(State());
    }

    private object ClearMenuLauncher()
    {
        _settings.ClearMenuLauncher();
        Changed();
        return State();
    }

    private Task<object?> CaptureMenuLauncher(JsonElement parameters)
    {
        var binding = Text(parameters, "binding")?.Trim();
        if (binding is not { Length: > 0 })
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Settings.MenuLauncherInvalid"));
        }

        if (_settings.CaptureMenuLauncher(binding))
        {
            Changed();
        }

        return Task.FromResult<object?>(State());
    }

    private Task<object?> AddMenuRule(JsonElement parameters)
    {
        var rule = ReadRule(parameters);
        if (parameters.TryGetProperty("blocked", out var blocked)
            && blocked.ValueKind == JsonValueKind.True)
        {
            _settings.AddMenuBlockedRule(rule);
        }
        else
        {
            _settings.AddMenuRule(rule);
        }

        Changed();
        return Task.FromResult<object?>(State());
    }

    private Task<object?> PreviewMenuRule(JsonElement parameters)
    {
        var key = Text(parameters, "key");
        if (key is { Length: > 0 })
        {
            _menuPreviewRule = key;
            _menuPreviewBlocked = parameters.TryGetProperty("blocked", out var blocked)
                && blocked.ValueKind == JsonValueKind.True;
        }

        return Task.FromResult<object?>(State());
    }

    private Task<object?> EditMenuRule(JsonElement parameters)
    {
        var row = FindMenuRule(parameters);
        if (row.IsDefault)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Settings.WindowRuleRequired"));
        }

        _settings.UpdateMenuRule(row, ReadRule(parameters));
        Changed();
        return Task.FromResult<object?>(State());
    }

    private Task<object?> RemoveMenuRule(JsonElement parameters)
    {
        var row = FindMenuRule(parameters);
        if (!row.IsDefault)
        {
            _settings.RemoveMenuRule(row);
            Changed();
        }

        return Task.FromResult<object?>(State());
    }

    private Task<object?> MoveMenuRule(JsonElement parameters)
    {
        var row = FindMenuRule(parameters);
        var step = parameters.TryGetProperty("step", out var given) && given.TryGetInt32(out var value)
            ? value
            : 0;
        _settings.MoveMenuRule(row, step);
        Changed();
        return Task.FromResult<object?>(State());
    }

    private Task<object?> MoveMenuRuleTo(JsonElement parameters)
    {
        var row = FindMenuRule(parameters);
        var key = Text(parameters, "target");
        var target = _settings.MenuRules.FirstOrDefault(candidate =>
            string.Equals(candidate.GroupKey, key, StringComparison.Ordinal));
        if (target is null)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Settings.WindowRuleRequired"));
        }

        _settings.MoveMenuRuleTo(row, target);
        Changed();
        return Task.FromResult<object?>(State());
    }

    private MenuRuleRow FindMenuRule(JsonElement parameters)
    {
        var key = Text(parameters, "key");
        var blocked = parameters.TryGetProperty("blocked", out var given)
            && given.ValueKind == JsonValueKind.True;
        var row = _settings.MenuRules.FirstOrDefault(candidate =>
            string.Equals(candidate.GroupKey, key, StringComparison.Ordinal)
            && candidate.IsBlocked == blocked);
        return row ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
            Strings.Get("Bridge.EditorNeedsField"));
    }

    private (string Key, bool Blocked, IReadOnlyList<SettingsMenuPreviewPage> Pages) MenuPreview()
    {
        var rule = _settings.MenuRules.FirstOrDefault(candidate =>
                string.Equals(candidate.GroupKey, _menuPreviewRule, StringComparison.Ordinal)
                && candidate.IsBlocked == _menuPreviewBlocked)
            ?? _settings.MenuRules.FirstOrDefault(candidate => candidate.IsDefault)
            ?? _settings.MenuRules.FirstOrDefault();
        if (rule is null || _settings.Project is not { } project || rule.IsBlocked)
        {
            return (rule?.GroupKey ?? "default", rule?.IsBlocked ?? false, []);
        }

        var pages = rule.IsDefault
            ? project.Triggers.DefaultContextMenuPages()
            : project.Triggers.ContextPagesFor(rule.Rule);
        var preview = new List<SettingsMenuPreviewPage>();
        var number = 0;
        foreach (var page in pages)
        {
            var cells = project.Triggers.Entries
                .Where(entry => entry.Spec is MenuSpec spec && spec.PageId == page.Id)
                .Select(entry =>
                {
                    var spec = (MenuSpec)entry.Spec!;
                    var macro = project.Macros.FirstOrDefault(candidate =>
                        string.Equals(candidate.Name, entry.MacroName, StringComparison.Ordinal));
                    return new SettingsMenuPreviewCell(spec.Row, spec.Column, entry.MacroName,
                        macro?.IsEnabled ?? false);
                })
                .ToList();
            preview.Add(new SettingsMenuPreviewPage(++number, cells));
        }

        return (rule.GroupKey, rule.IsBlocked, preview);
    }
}
