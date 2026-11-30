using System.Linq;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Editing;
using WhaleGenie.Models;
using WhaleGenie.Tests.Support;
using Xunit;

namespace WhaleGenie.Tests;

public class HeadlessActionSessionTests
{
    private static HeadlessEditorSession Open(out ProjectWorkspace workspace)
    {
        workspace = new ProjectWorkspace();
        workspace.AddMacro(new MacroItem { Name = "actions" });
        return HeadlessEditorSession.Open(workspace, "actions");
    }

    private static EditorActionFieldSnapshot Field(EditorActionFormSnapshot form, string name)
        => form.Rows.Concat(form.AdvancedRows).SelectMany(row => row.Cells)
            .First(field => field.Name == name);


    [Fact]
    public void A_step_duration_is_read_in_the_unit_beside_it()
    {
        var session = Open(out _);
        session.OpenActionDraft("control.delay");
        session.ActionForm.PatchMeta("timeoutMs", "2", "s");

        var timeout = session.ActionFormState().Meta.Timeout;
        Assert.Equal(2000, timeout.Milliseconds);
        Assert.Equal("s", timeout.Unit);
    }

    [Fact]
    public void A_name_field_offers_the_value_window()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("control.setVariable");
        var field = Field(form, "name");

        Assert.Equal("Name", field.ValueForm);
        Assert.True(field.OffersValue);
    }

    [Fact]
    public void A_percent_number_does_not_offer_the_value_window()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("vision.findImage");
        var field = Field(form, "tolerance");

        Assert.True(field.IsPercent);
        Assert.False(field.OffersValue);
    }

    [Fact]
    public void A_decimal_number_survives_the_number_edit()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("vision.findImage");
        session.ActionForm.PatchField("tolerance", "number", "12.5");

        var after = Field(session.ActionFormState(), "tolerance");
        Assert.Equal("12.5", after.Value);
    }

    [Fact]
    public void Execution_settings_are_written_into_the_step_meta()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("control.delay");
        session.ActionForm.PatchMeta("timeoutMs", "500", "ms");
        session.ActionForm.PatchMeta("retryCount", "2", "");
        session.ActionForm.PatchMeta("retryDelayMs", "250", "ms");
        session.ActionForm.PatchMeta("delayBeforeMs", "100", "ms");
        session.ActionForm.PatchMeta("delayAfterMs", "50", "ms");
        session.ActionForm.PatchMeta("retryBackoff", "doubling", "");
        session.ActionForm.PatchMeta("onError", "continue", "");

        var after = session.ActionFormState().Meta;
        Assert.Equal(500, after.Timeout.Milliseconds);
        Assert.Equal(2, after.RetryCount);
        Assert.Equal(250, after.RetryDelay.Milliseconds);
        Assert.Equal(100, after.DelayBefore.Milliseconds);
        Assert.Equal(50, after.DelayAfter.Milliseconds);
        Assert.Equal("doubling", after.RetryBackoff);
        Assert.Equal("continue", after.OnError);

        session.ConfirmActionDraft();
        var step = session.Snapshot().Steps.Single();
        Assert.Equal(500, step.TimeoutMs);
        Assert.Equal(2, step.RetryCount);
        Assert.Equal("Continue", step.OnError);
    }

    [Fact]
    public void An_unsaved_action_still_has_a_capture_folder()
    {
        var session = Open(out _);
        session.OpenActionDraft("vision.capture");
        var request = session.ActionForm.PreparePick("path", -1, "capture");

        Assert.NotNull(request);
        Assert.False(string.IsNullOrWhiteSpace(request!.AssetFolder));
    }

    [Fact]
    public void A_result_is_written_only_after_it_is_ticked_and_named()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("clipboard.readText");
        var result = form.Returns.First();
        session.ActionForm.PatchReturn(result.Key, ticked: false, name: null);
        Assert.False(session.ActionFormState().Returns.First(row => row.Key == result.Key).Ticked);

        session.ActionForm.PatchReturn(result.Key, ticked: true, name: "found");
        var after = session.ActionFormState().Returns.First(row => row.Key == result.Key);
        Assert.True(after.Ticked);
        Assert.Equal("found", after.Name);

        session.ConfirmActionDraft();
        var step = session.Snapshot().Steps.Single();
        var returns = step.Parameters.First(parameter => parameter.Name == "returns");
        var row = returns.Rows.Single();
        Assert.Equal(result.Key, row.Cells[0]);
        Assert.Equal("found", row.Cells[1]);
    }

    [Fact]
    public void Hotstring_trigger_options_survive_the_round_trip()
    {
        var session = Open(out _);
        session.AddTrigger("Hotstring");
        var trigger = session.Snapshot().Triggers.Single();

        session.SetTriggerHotstring(trigger.Id, "abc");
        session.SetTriggerHotstringOption(trigger.Id, "endChars", ";,.");
        session.SetTriggerHotstringOption(trigger.Id, "insideWord", "true");
        session.SetTriggerHotstringOption(trigger.Id, "keepEnd", "false");

        var after = session.Snapshot().Triggers.Single();
        Assert.Equal(";,.", after.HotstringEndChars);
        Assert.True(after.HotstringInsideWord);
        Assert.False(after.HotstringKeepEnd);
    }

    [Fact]
    public void Hotstring_end_keys_toggle_and_keep_a_captured_key()
    {
        var session = Open(out _);
        session.AddTrigger("Hotstring");
        var trigger = session.Snapshot().Triggers.Single();
        session.SetTriggerHotstring(trigger.Id, "abc");

        var space = session.Snapshot().Triggers.Single().HotstringEndKeys
            .First(key => key.Value == " ");
        session.SetTriggerHotstringEndKey(trigger.Id, " ", false);
        var after = session.Snapshot().Triggers.Single();
        Assert.False(after.HotstringEndKeys.First(key => key.Value == " ").Checked);

        session.CaptureTriggerHotstringEnd(trigger.Id, "~");
        after = session.Snapshot().Triggers.Single();
        Assert.Contains(after.HotstringEndKeys, key => key.Value == "~" && key.IsCustom && key.Checked);

        session.ResetTriggerHotstringEndKeys(trigger.Id);
        after = session.Snapshot().Triggers.Single();
        Assert.DoesNotContain(after.HotstringEndKeys, key => key.IsCustom);
    }

    /// <summary>
    /// A window taken from the picker fills the whole rule, not just the title: the page sends
    /// title, program and class, and every one of them has to reach the entry.
    /// </summary>
    [Fact]
    public void A_picked_window_fills_the_interface_rule()
    {
        var session = Open(out _);
        session.AddTrigger("Interface");
        var trigger = session.Snapshot().Triggers.Single();
        session.SetTriggerInterface(trigger.Id, "title", "Calculator");
        session.SetTriggerInterface(trigger.Id, "process", "calc");
        session.SetTriggerInterface(trigger.Id, "class", "CalcFrame");

        var after = session.Snapshot().Triggers.Single();
        Assert.Equal("Calculator", after.InterfaceTitle);
        Assert.Equal("calc", after.InterfaceProcess);
        Assert.Equal("CalcFrame", after.WindowClass);
        Assert.Equal("Calculator", after.Summary);
    }

    /// <summary>
    /// Both window-shaped entries keep the comparison in the one spelling the group key and the
    /// shared form use. The older field wrote the capitalised name; an entry saved from it must not
    /// become a second group with its own panel place.
    /// </summary>
    [Theory]
    [InlineData("Window")]
    [InlineData("Interface")]
    public void An_older_comparison_spelling_is_written_canonically(string kind)
    {
        var session = Open(out _);
        session.AddTrigger(kind);
        var trigger = session.Snapshot().Triggers.Single();
        if (kind == "Window")
        {
            session.SetTriggerWindow(trigger.Id, "title", "Notepad");
            session.SetTriggerWindow(trigger.Id, "how", "TitleContains");
            Assert.Equal(WindowHow.TitleContains,
                session.Snapshot().Triggers.Single().WindowHow);
        }
        else
        {
            session.SetTriggerInterface(trigger.Id, "title", "Notepad");
            session.SetTriggerInterface(trigger.Id, "how", "TitleContains");
            Assert.Equal(WindowHow.TitleContains,
                session.Snapshot().Triggers.Single().InterfaceHow);
        }
    }

    [Fact]
    public void Interface_hotkey_is_saved_for_the_window_group()
    {
        var session = Open(out _);
        session.AddTrigger("Interface");
        var trigger = session.Snapshot().Triggers.Single();
        session.SetTriggerInterface(trigger.Id, "title", "Notepad");
        session.SetTriggerInterfaceHotkey(trigger.Id, "Ctrl+F8");

        var after = session.Snapshot().Triggers.Single();
        Assert.Equal("Ctrl+F8", after.InterfaceHotkey);
        Assert.Empty(after.InterfaceHotkeyProblem);
    }

    [Fact]
    public void Recording_options_are_part_of_the_document_snapshot()
    {
        var session = Open(out _);
        session.SetRecordOption("mouseMovement", "false");
        session.SetRecordOption("positionCapture", "1");
        session.SetRecordOption("ignoreDelaysBelowMs", "120");

        var recording = session.Snapshot().Recording;
        Assert.False(recording.MouseMovement);
        Assert.Equal(1, recording.PositionIndex);
        Assert.Equal(120, recording.IgnoreDelaysBelowMs);
        Assert.True(session.IsDirty);
    }

    [Fact]
    public void A_window_rule_can_be_applied_to_a_draft_field()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("window.activate");
        var field = form.Rows.SelectMany(row => row.Cells).First(cell => cell.IsWindowRule);
        const string rule = "{\"title\":\"Notepad\",\"process\":\"notepad\",\"class\":\"Notepad\",\"handle\":0,\"how\":\"TitleContains\",\"caseSensitive\":false,\"trim\":true,\"multiline\":false}";

        session.ActionForm.PatchWindow(field.Name, "rule", rule);
        var after = Field(session.ActionFormState(), field.Name);
        Assert.False(string.IsNullOrEmpty(after.WindowRuleSummary));
        Assert.False(after.IsFollowingWindow);
    }

    [Fact]
    public void A_picked_region_row_is_counted_from_the_window_it_is_anchored_to()
    {
        var session = Open(out _);
        session.OpenActionDraft("ocr.findText");
        var form = session.ActionForm.Form;
        form.Windows = new WindowsForChecks()
            .Add(7, "Notepad - notes.txt", "notepad", "Notepad")
            .Place(7, 250, 120, 800, 600)
            .ClientAt(7, 255, 123);
        form.Parameters.First(parameter => parameter.Definition.Name == "anchorMode").Option =
            form.Parameters.First(parameter => parameter.Definition.Name == "anchorMode")
                .Choices.First(choice => choice.Value == "window");
        form.Parameters.First(parameter => parameter.Definition.Name == "window")
            .ApplyWindowRule(new WindowRule(Title: "Notepad"));
        session.ActionForm.AddRow("region");

        var request = session.ActionForm.PreparePick("region", 0, "region");
        Assert.NotNull(request);
        session.ActionForm.ApplyPick(request!, new EditorPickResult(true, 255, 123, 200, 100,
            0, 0, string.Empty, string.Empty, string.Empty, "Notepad", string.Empty, [], [],
            string.Empty, false));

        var region = Field(session.ActionFormState(), "region");
        var row = Assert.Single(region.Regions);
        Assert.Equal("0", row.X.Text);
        Assert.Equal("0", row.Y.Text);
        Assert.Equal("200", row.Width.Text);
        Assert.Equal("100", row.Height.Text);
    }

    [Fact]
    public void A_picked_window_keeps_the_comparison_already_chosen()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("window.activate");
        var field = form.Rows.SelectMany(row => row.Cells).First(cell => cell.IsWindowRule);
        session.ActionForm.PatchWindow(field.Name, "rule",
            "{\"title\":\"Calculator\",\"process\":\"calc\",\"class\":\"CalcFrame\",\"handle\":2," +
            "\"how\":\"process\",\"caseSensitive\":false,\"trim\":true,\"multiline\":false}");

        var request = session.ActionForm.PreparePick(field.Name, -1, "window");
        Assert.NotNull(request);
        session.ActionForm.ApplyPick(request!, new EditorPickResult(true, 0, 0, 0, 0, 0, 0,
            string.Empty, string.Empty, string.Empty, "Notepad",
            "{\"title\":\"Untitled - Notepad\",\"process\":\"notepad\",\"class\":\"Notepad\"," +
            "\"handle\":1,\"how\":\"titleContains\",\"caseSensitive\":false,\"trim\":true," +
            "\"multiline\":false}", [], [], string.Empty, false));

        var after = Field(session.ActionFormState(), field.Name);
        Assert.True(WindowRule.TryParse(after.Value, out var rule));
        Assert.Equal(WindowHow.Process, rule.How);
        Assert.Equal("notepad", rule.Process);
    }

    [Fact]
    public void A_row_cell_keeps_a_variable_when_the_page_sends_its_parts()
    {
        // The page sends the shape a cell is made of, not the line it is drawn as. A name that went
        // through the line as text is how a region stopped pointing at the variable it named.
        var session = Open(out _);
        session.OpenActionDraft("vision.findImage");
        session.ActionForm.AddRow("region");
        session.ActionForm.AddRow("region");
        session.ActionForm.PatchRow("region", 0, "variable", string.Empty,
            [new EditorValuePartSnapshot("name", string.Empty, "区域")]);
        session.ActionForm.PatchRow("region", 1, "x", string.Empty,
            [new EditorValuePartSnapshot("name", string.Empty, "坐标")]);

        var step = session.ActionForm.BuildStepForSave();
        var region = step.Parameters.First(parameter => parameter.Name == "region");
        Assert.IsType<VariableNode>(region.Rows[0].Cell("text"));
        Assert.IsType<VariableNode>(region.Rows[1].Cell("x"));
    }

    /// <summary>
    /// The look picker is there to fill a pattern, so it may not require that pattern to be
    /// complete already. Its anchor is the base colour search, with the point rows left out.
    /// </summary>
    [Fact]
    public void Opening_the_look_picker_does_not_require_complete_colour_rows()
    {
        var session = Open(out _);
        session.OpenActionDraft("vision.findColors");
        session.ActionForm.AddRow("points");

        var saved = session.ActionForm.BuildStepForSave();
        var anchor = HeadlessActionSession.LookAnchorStep(new[] { saved }.ToExecutable()[0]);

        Assert.Equal("vision.findColor", anchor.Type);
        Assert.DoesNotContain(anchor.Parameters, parameter => parameter.Name == "points");
        Assert.Empty(session.ActionForm.Form.ColourPoints(completeOnly: true));
        Assert.Single(session.ActionForm.Form.ColourPoints());
    }

    /// <summary>
    /// A picked point reaches the click offset exactly as the picker computed it: relative to the
    /// hit centre, not counted from the screen or the window corner a second time.
    /// </summary>
    [Fact]
    public void Applying_a_picked_offset_writes_the_delta_it_was_given()
    {
        var session = Open(out _);
        session.OpenActionDraft("vision.clickImage");
        var frame = new ImageFrame(2, 2, new byte[2 * 2 * 4]);
        var look = new StepLook
        {
            StepId = "step",
            StepType = "vision.findImage",
            Kind = LookKind.Template,
            Frame = frame,
            Origin = new ScreenPoint(100, 200),
            Boxes =
            [
                new LookBox(new ImageMatch(1, new ScreenPoint(150, 220), new ScreenSize(20, 20)),
                    LookRole.Hit),
            ],
            ChosenIndex = 1,
        };
        var request = new EditorLookRequest(EditorLookMode.Offset, look, frame,
            new ScreenPoint(100, 200), new ScreenPoint(150, 220), [], []);

        session.ActionForm.ApplyLook(request, new EditorLookResult(true, 10, 50, []));

        var form = session.ActionFormState();
        Assert.Equal("10", Field(form, "offsetX").Value);
        Assert.Equal("50", Field(form, "offsetY").Value);
    }
}
