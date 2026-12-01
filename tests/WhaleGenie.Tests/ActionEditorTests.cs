using System.IO;
using System.Linq;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Editing;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using Xunit;

namespace WhaleGenie.Tests;

public class ActionEditorTests
{
    private static EditorActionFieldSnapshot Field(EditorActionFormSnapshot form, string name)
        => form.Rows.SelectMany(row => row.Cells).First(field => field.Name == name);

    private static HeadlessEditorSession Open(out ProjectWorkspace workspace)
    {
        workspace = new ProjectWorkspace();
        workspace.AddMacro(new MacroItem { Name = "actions" });
        return HeadlessEditorSession.Open(workspace, "actions");
    }

    [Fact]
    public void A_model_file_is_not_read_as_a_picture_preview()
    {
        var folder = Directory.CreateTempSubdirectory("wg-model-preview-");
        try
        {
            var model = Path.Combine(folder.FullName, "large.onnx");
            File.WriteAllBytes(model, new byte[5 * 1024 * 1024]);
            var session = Open(out _);
            var form = session.OpenActionDraft("vision.detect");

            session.PatchParameter(form.StepId, "model", model);
            var field = Field(session.ActionFormState(), "model");

            Assert.True(field.IsPath);
            Assert.Null(field.ImagePreview);
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    [Fact]
    public void An_action_form_is_a_draft_until_it_is_confirmed()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("control.delay");

        Assert.True(form.Open);
        Assert.False(form.IsEditing);
        Assert.True(form.CanConfirm);
        Assert.Empty(session.Snapshot().Steps);
        Assert.False(session.IsDirty);

        session.PatchParameter(form.StepId, "ms", "750");
        Assert.Equal("750", Field(session.ActionFormState(), "ms").Value);
        Assert.Empty(session.Snapshot().Steps);

        var after = session.ConfirmActionDraft();
        Assert.Single(after.Steps);
        Assert.True(session.IsDirty);
        Assert.False(session.ActionFormState().Open);
    }

    [Fact]
    public void Cancelling_an_action_form_leaves_the_tree_untouched()
    {
        var session = Open(out _);
        session.OpenActionDraft("control.delay");
        session.CancelActionDraft();

        Assert.Empty(session.Snapshot().Steps);
        Assert.False(session.IsDirty);
        Assert.False(session.ActionFormState().Open);
    }

    [Fact]
    public void Editing_is_committed_only_by_confirming()
    {
        var session = Open(out _);
        var step = session.AddStep("control.delay");
        session.PatchParameter(step.Id, "ms", "500");

        var form = session.OpenStepDraft(step.Id);
        Assert.True(form.IsEditing);
        session.PatchParameter(form.StepId, "ms", "900");
        session.CancelActionDraft();
        Assert.Equal("500", session.Snapshot().Steps.Single().Parameters
            .Single(parameter => parameter.Name == "ms").Value);

        session.OpenStepDraft(step.Id);
        session.PatchParameter(step.Id, "ms", "900");
        session.ConfirmActionDraft();
        Assert.Equal("900", session.Snapshot().Steps.Single().Parameters
            .Single(parameter => parameter.Name == "ms").Value);
    }

    [Fact]
    public void A_draft_can_be_inserted_before_a_drop_target()
    {
        var session = Open(out _);
        var first = session.AddStep("control.delay");
        var second = session.AddStep("control.note");
        var form = session.OpenActionDraft("control.delay", targetStepId: second.Id, before: true);
        session.ConfirmActionDraft();

        var steps = session.Snapshot().Steps;
        Assert.Equal(3, steps.Count);
        Assert.Equal(second.Id, steps[2].Id);
        Assert.NotEqual(first.Id, steps[1].Id);
    }

    [Fact]
    public void Required_fields_keep_the_confirm_button_disabled()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("vision.findImage");

        Assert.False(form.CanConfirm);
        Assert.Contains("图片", form.ValidationMessage);
    }

    [Fact]
    public void Picture_fields_suggest_the_picture_variable_names_the_macro_can_see()
    {
        var session = Open(out var workspace);
        workspace.Variables.Adopt(new VariableDefinition
        {
            Name = "shot",
            Scope = VariableScope.Global,
            Type = ValueKind.Text,
        });
        var form = session.OpenActionDraft("vision.findImage");

        Assert.Contains("shot", Field(form, "images").Suggestions);
        var after = session.ActionForm.AddRow("images");
        Assert.Contains("shot", Assert.Single(after.Rows.SelectMany(row => row.Cells)
            .Single(field => field.Name == "images").Images).Suggestions);
    }

    [Fact]
    public void A_browser_action_requires_a_timeout_because_the_device_has_a_fallback()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("browser.goTo");
        session.PatchParameter(form.StepId, "url", "https://example.com");
        Assert.True(session.ActionFormState().CanConfirm);

        session.ActionForm.PatchMeta("timeoutMs", string.Empty, "ms");
        var after = session.ActionFormState();

        Assert.True(after.Meta.TimeoutRequired);
        Assert.Equal(30000, after.Meta.TimeoutFallbackMs);
        Assert.False(after.CanConfirm);
        Assert.Contains(Strings.Get("Add.StepTimeout"), after.ValidationMessage);
    }

    [Fact]
    public void The_value_window_can_edit_a_draft_field()
    {
        var session = Open(out _);
        var form = session.OpenActionDraft("control.delay");
        session.OpenValue(form.StepId, "ms");
        session.ValueCommand(new ValueEditorCommand("clear"));
        session.ValueCommand(new ValueEditorCommand("place", Token: "750"));
        session.ConfirmValue();

        Assert.Equal("750", Field(session.ActionFormState(), "ms").Value);
        Assert.Empty(session.Snapshot().Steps);
    }
}
