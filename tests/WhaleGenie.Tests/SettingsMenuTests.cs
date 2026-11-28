using System;
using System.IO;
using WhaleGenie.Core.Devices;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Tests.Support;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

public class SettingsMenuTests
{
    [Fact]
    public void The_menu_launcher_accepts_one_keyboard_or_side_button_binding()
    {
        InOwnSettings(() =>
        {
            var viewModel = new SettingsViewModel(() => DriverInputState.Ready);

            Assert.True(viewModel.CaptureMenuLauncher("F11"));
            Assert.Equal("F11", LocalSettings.LoadMenuLauncher());
            Assert.True(viewModel.CaptureMenuLauncher("Mouse 4"));
            Assert.Equal("Mouse 4", LocalSettings.LoadMenuLauncher());
            Assert.False(viewModel.CaptureMenuLauncher("Wheel Down"));
            Assert.Equal("Mouse 4", LocalSettings.LoadMenuLauncher());
            Assert.True(viewModel.CaptureMenuLauncher("Mouse Middle"));
            Assert.Equal("Mouse Middle", LocalSettings.LoadMenuLauncher());
        });
    }

    [Fact]
    public void Window_rules_keep_multiple_pages_under_one_rule()
    {
        var project = new MainViewModel();
        var viewModel = new SettingsViewModel(() => DriverInputState.Ready,
            project: project.Workspace, markMenuChanged: project.MarkMenuChanged, system: project.SystemSwitch);

        viewModel.AddMenuRule(new WindowRule(Title: "Notepad"));
        var row = viewModel.MenuRules.Single(candidate => !candidate.IsDefault);
        viewModel.AddMenuPage(row);

        Assert.Equal(2, viewModel.MenuRules.Count);
        Assert.True(viewModel.MenuRules[0].IsDefault);
        Assert.Equal(2, viewModel.MenuRules[1].PageCount);
        Assert.Empty(viewModel.MenuRuleProblem);
    }

    [Fact]
    public void A_blocked_program_is_listed_and_can_be_unblocked_from_window_rules()
    {
        var project = new MainViewModel();
        var viewModel = new SettingsViewModel(() => DriverInputState.Ready,
            project: project.Workspace, markMenuChanged: project.MarkMenuChanged, system: project.SystemSwitch);
        var rule = new WindowRule(Process: "game", How: WindowHow.ProcessEquals);
        project.Triggers.BlockedMenuRules.Add(rule);
        viewModel.RefreshMenuRules();

        var blocked = Assert.Single(viewModel.MenuRules, row => row.IsBlocked);
        Assert.Equal(Strings.Get("Settings.MenuRuleBlocked"), blocked.PageCountLabel);

        viewModel.AddMenuPage(blocked);
        Assert.Empty(project.Triggers.ContextMenuPages());

        viewModel.RemoveMenuRule(blocked);
        Assert.Empty(project.Triggers.BlockedMenuRules);
        Assert.DoesNotContain(viewModel.MenuRules, row => row.IsBlocked);
    }

    [Fact]
    public void The_menu_can_be_limited_to_programs_with_their_own_rule()
    {
        InOwnSettings(() =>
        {
            var desktop = new WindowsForChecks()
                .Add(1, "Untitled - Notepad", "notepad", "Notepad")
                .Add(2, "Calculator", "calc", "CalcFrame");
            var project = new MainViewModel();
            var viewModel = new SettingsViewModel(() => DriverInputState.Ready,
                project: project.Workspace, markMenuChanged: project.MarkMenuChanged,
                system: project.SystemSwitch);
            project.IsRunning = true;
            viewModel.CaptureMenuLauncher("F11");

            Assert.False(project.Triggers.HasContextMenuRule(desktop.Open[0], desktop));
            viewModel.SetMenuOnlyInPrograms(true);
            Assert.True(LocalSettings.LoadMenuOnlyInPrograms());
            Assert.True(GlobalHotkeyPlan.From(project.Workspace, project.SystemSwitch,
                "Home", "F11", true).MenuOnlyInPrograms);
            Assert.Equal(Strings.Get("Settings.MenuOnlyInProgramsNoRule"),
                viewModel.MenuLauncherStatus);

            project.Triggers.EnsureProcessMenuRule(desktop.Open[0], "notepad", "Notepad");
            Assert.True(project.Triggers.HasContextMenuRule(desktop.Open[0], desktop));
            Assert.False(project.Triggers.HasContextMenuRule(desktop.Open[1], desktop));
            var empty = project.Triggers.AddContextMenuPage(WindowRule.Empty);
            Assert.False(project.Triggers.HasContextMenuRule(desktop.Open[1], desktop));
            project.Triggers.RemoveMenuPage(empty.Id);
            Assert.Equal(Strings.Get("Settings.MenuEmpty"), viewModel.MenuLauncherStatus);

            viewModel.SetMenuOnlyInPrograms(false);
            Assert.False(LocalSettings.LoadMenuOnlyInPrograms());
        });
    }

    [Fact]
    public void The_launcher_status_explains_system_empty_and_ready_states()
    {
        InOwnSettings(() =>
        {
            var project = new MainViewModel();
            var viewModel = new SettingsViewModel(() => DriverInputState.Ready,
                project: project.Workspace, markMenuChanged: project.MarkMenuChanged, system: project.SystemSwitch);
            viewModel.CaptureMenuLauncher("F11");

            Assert.Equal(Strings.Get("Settings.MenuSystemOff"), viewModel.MenuLauncherStatus);

            project.IsRunning = true;
            Assert.Equal(Strings.Get("Settings.MenuEmpty"), viewModel.MenuLauncherStatus);

            var macro = new MacroItem { Name = "run" };
            project.Macros.Add(macro);
            project.Triggers.Entries.Add(new TriggerEntry
            {
                MacroName = macro.Name,
                Spec = new MenuSpec(project.Triggers.CommonMenuPages()[0].Id, 0, 0),
            });
            Assert.Equal(Strings.Get("Settings.MenuReady"), viewModel.MenuLauncherStatus);
        });
    }

    [Fact]
    public void Dragging_a_rule_down_moves_its_page_block_after_the_target()
    {
        var project = new MainViewModel();
        var viewModel = new SettingsViewModel(() => DriverInputState.Ready,
            project: project.Workspace, markMenuChanged: project.MarkMenuChanged, system: project.SystemSwitch);
        viewModel.AddMenuRule(new WindowRule(Title: "Notepad"));
        viewModel.AddMenuRule(new WindowRule(Title: "Browser"));
        viewModel.AddMenuRule(new WindowRule(Title: "Office"));

        var notepad = viewModel.MenuRules.Single(row => row.Summary.Contains("Notepad"));
        var browser = viewModel.MenuRules.Single(row => row.Summary.Contains("Browser"));
        viewModel.MoveMenuRuleTo(notepad, browser);

        Assert.Equal(["Browser", "Notepad", "Office"],
            viewModel.MenuRules.Where(row => !row.IsDefault)
                .Select(row => row.Rule.MatchValue));
    }

    private static void InOwnSettings(Action check)
    {
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-settings-" + Guid.NewGuid().ToString("N"));
        var stored = LocalSettings.FilePath;
        try
        {
            Directory.CreateDirectory(folder);
            LocalSettings.FilePath = Path.Combine(folder, "settings.json");
            check();
        }
        finally
        {
            LocalSettings.FilePath = stored;
            if (Directory.Exists(folder))
            {
                Directory.Delete(folder, true);
            }
        }
    }
}
