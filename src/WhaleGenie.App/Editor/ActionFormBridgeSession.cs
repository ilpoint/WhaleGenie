using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Storage;
using WhaleGenie.ValueEditing;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Bridge;

/// <summary>
/// The host-side seam for the action form. The bridge asks this session for the form it already
/// knows; the editing layer stays behind the adapter, so the next migration can replace the
/// implementation without changing the bridge's call sites.
/// </summary>
internal sealed class ActionFormBridgeSession
{
    private readonly ProjectWorkspace _workspace;
    private readonly MacroItem _macro;
    private readonly IDeviceLayer? _devices;
    private HeadlessActionSession? _action;
    private ActionFormBridgeDraft? _draft;

    private ActionFormBridgeSession(ProjectWorkspace workspace, MacroItem macro,
        IDeviceLayer? devices)
    {
        _workspace = workspace;
        _macro = macro;
        _devices = devices;
    }

    public static ActionFormBridgeSession OpenDraft(ProjectWorkspace workspace, MacroItem draft,
        IDeviceLayer? devices, IEditorSettings? settings)
        => new(workspace, draft, devices);

    public ActionFormBridgeDraft ActionForm => _draft
        ?? throw new InvalidOperationException("no action is being edited");

    public EditorActionFormSnapshot OpenStepDraft(string stepId)
    {
        var step = _macro.Steps.FirstOrDefault(candidate =>
            string.Equals(candidate.Id, stepId, StringComparison.Ordinal))
            ?? throw new InvalidOperationException("the node is not in the form draft");
        _action = Create(step.Type, step);
        _draft = new ActionFormBridgeDraft(_action);
        return _action.Snapshot();
    }

    public EditorActionFormSnapshot OpenActionDraft(string type, string parentId, string listName)
    {
        _action = Create(type, null);
        _draft = new ActionFormBridgeDraft(_action);
        return _action.Snapshot();
    }

    public void ConfirmActionDraft()
    {
        _action = null;
        _draft = null;
    }

    public void CancelActionDraft()
    {
        _action = null;
        _draft = null;
    }

    public EditorValueSnapshot OpenCallArgumentValue(string name) => Required().OpenCallArgumentValue(name);

    public EditorValueSnapshot OpenDeclarationValue(int index)
        => throw new InvalidOperationException("macro declarations are edited in the project, not a node form");

    public EditorValueSnapshot OpenGlobalValue() => Required().OpenGlobalValue();

    public EditorValueSnapshot OpenVariableValue(string family, string name)
        => throw new InvalidOperationException("variables are edited in the project, not a node form");

    public EditorValueSnapshot OpenRowValue(string step, string parameter, int row, string column)
        => Required().OpenRowValue(parameter, row, column);

    public EditorValueSnapshot OpenConditionValue(string step, string parameter, int[] path, string field)
        => Required().OpenConditionValue(parameter, path, field);

    public EditorValueSnapshot OpenValue(string step, string parameter)
        => Required().OpenValue(parameter);

    public EditorValueSnapshot ValueCommand(ValueEditorCommand command) => Required().ValueCommand(command);

    public EditorValueOutcome ConfirmValue() => Required().ConfirmValue();

    public EditorValueOutcome CancelValue() => Required().CancelValue();

    public void CloseValueEditor() => Required().CloseValueEditor();

    private HeadlessActionSession Required() => _action
        ?? throw new InvalidOperationException("no action is being edited");

    private HeadlessActionSession Create(string type, MacroStep? original)
    {
        var actions = ActionCatalog.PlaceableActions;
        var macros = _workspace.Macros.Select(macro => macro.Callable).ToList();
        var form = new AddActionViewModel(actions, [], macros, [], original is null
            ? StepIds.Next(new HashSet<string>())
            : null, [], false, string.Empty, [])
        {
            Variables = _workspace.Variables,
            Persisted = _workspace.Persisted,
            Windows = _devices?.Windows,
            Ui = _devices?.Ui,
            Clipboard = _devices?.Clipboard,
            AssetFolder = _workspace.CurrentPath is { Length: > 0 } current
                ? MacroPackage.AssetFolderFor(current)
                : ImageAssets.DefaultFolder(),
            NextStepId = StepIds.Next,
        };

        if (original is null)
        {
            form.SelectAction(type);
        }
        else
        {
            form.LoadFrom(original);
        }

        return new HeadlessActionSession(form, original, new TrialHost());
    }
}

/// <summary>The command surface of one open action draft; every method returns the next snapshot.</summary>
internal sealed class ActionFormBridgeDraft(HeadlessActionSession form)
{
    public bool IsEditing => form.IsEditing;

    public bool CanSave => form.Form.CanSave;

    public string ValidationMessage => form.Snapshot().ValidationMessage;

    public bool CannotBeUndone => form.CannotBeUndone;

    public string IrreversibleQuestion => form.IrreversibleQuestion;

    public EditorActionFormSnapshot Snapshot() => form.Snapshot();

    public MacroStep BuildStepForSave() => form.BuildStepForSave();

    public void ApplyFields(IReadOnlyDictionary<string, IReadOnlyDictionary<string, string>> fields)
    {
        foreach (var (name, values) in fields)
        {
            foreach (var (field, value) in values)
            {
                form.PatchField(name, field, value);
            }
        }
    }

    public void ApplyReturn(string key, bool? ticked, string? name)
    {
        form.PatchReturn(key, ticked, name);
    }

    public void ApplyWindow(string name, string choice, string value)
    {
        form.PatchWindow(name, choice, value);
    }

    public void ApplyCallArgument(string name, bool? given, string? value)
    {
        form.PatchCallArgument(name, given, value, null);
    }

    public void ApplyMeta(string field, string value, string unit)
    {
        form.PatchMeta(field, value, unit);
    }

    public void ApplyGlobal(string field, string value)
    {
        form.PatchGlobal(field, value, null);
    }

    public void ApplyRow(string name, int index, string column, string value)
    {
        form.PatchRow(name, index, column, value, null);
    }

    public void ApplyBranches(int count)
    {
        for (var index = 0; index < count; index++)
        {
            form.AddBranch();
        }
    }

    public void ApplyRowOperation(string kind, string name, int index, int by)
    {
        switch (kind)
        {
            case "add":
                form.AddRow(name);
                break;
            case "remove":
                form.RemoveRow(name, index);
                break;
            case "move":
                form.MoveRow(name, index, by);
                break;
        }
    }

    public void ApplyCondition(string kind, string name, int[] path, string field, string value, string join)
    {
        switch (kind)
        {
            case "rowAdd":
                form.AddConditionRow(name, path);
                break;
            case "groupAdd":
                form.AddConditionGroup(name, path);
                break;
            case "rowRemove":
                form.RemoveConditionNode(name, path);
                break;
            case "row":
                form.SetConditionRow(name, path, field, value);
                break;
            case "join":
                form.SetConditionJoin(name, path, join);
                break;
        }
    }

    public EditorActionFormSnapshot MarkProvided(IReadOnlySet<string> names)
    {
        foreach (var parameter in form.Form.Parameters.Where(parameter => names.Contains(parameter.Definition.Name)))
        {
            parameter.IsProvidedExternally = true;
        }

        return Snapshot();
    }

    public EditorActionFormSnapshot SetPage(string page) => form.SetPage(page);

    public EditorActionFormSnapshot PatchField(string name, string field, string value)
        => form.PatchField(name, field, value);

    public EditorActionFormSnapshot AddRow(string name) => form.AddRow(name);

    public EditorActionFormSnapshot RemoveRow(string name, int index) => form.RemoveRow(name, index);

    public EditorActionFormSnapshot MoveRow(string name, int index, int by) => form.MoveRow(name, index, by);

    public EditorActionFormSnapshot PatchRow(string name, int index, string column, string value,
        IReadOnlyList<EditorValuePartSnapshot>? parts) => form.PatchRow(name, index, column, value, parts);

    public EditorActionFormSnapshot PatchReturn(string key, bool? ticked, string? name)
        => form.PatchReturn(key, ticked, name);

    public EditorActionFormSnapshot FixReturnName(string key) => form.FixReturnName(key);

    public EditorActionFormSnapshot PatchCallArgument(string name, bool? given, string? value,
        IReadOnlyList<EditorValuePartSnapshot>? parts) => form.PatchCallArgument(name, given, value, parts);

    public EditorActionFormSnapshot PatchMeta(string field, string value, string unit)
        => form.PatchMeta(field, value, unit);

    public EditorActionFormSnapshot PatchGlobal(string field, string value,
        IReadOnlyList<EditorValuePartSnapshot>? parts) => form.PatchGlobal(field, value, parts);

    public EditorActionFormSnapshot AddBranch() => form.AddBranch();

    public EditorActionFormSnapshot PatchWindow(string name, string choice, string value)
        => form.PatchWindow(name, choice, value);

    public EditorActionFormSnapshot ApplyWindowRule(string name, string rule)
        => form.ApplyWindowRule(name, rule);

    public EditorActionFormSnapshot ApplyPadKey(string name, string key, int index, string mode)
        => form.ApplyPadKey(name, key, index, mode);

    public EditorKeyPadSnapshot KeyPad(string mode) => form.KeyPad(mode);

    public EditorWindowPreviewSnapshot? PreviewWindowRule(string name, string? rule)
        => form.PreviewWindowRule(name, rule);

    public Task<EditorTrialResult> RunTrialAsync(IDeviceLayer devices, IMacroLibrary library,
        VariableSession variables) => form.RunTrialAsync(devices, library, variables);

    public PageTarget BrowserTarget(string selectorName, int? upto = null) => form.BrowserTarget(selectorName, upto);

    public string FieldText(string name) => form.FieldText(name);

    public WindowRule TestWindowRule(string name) => form.TestWindowRule(name);

    public EditorActionFormSnapshot Say(string message, bool warning) => form.Say(message, warning);

    public EditorActionFormSnapshot SayNarrow(string name, int index, HighlightResult found)
        => form.SayNarrow(name, index, found);

    public EditorActionFormSnapshot AddConditionRow(string name, int[] path)
        => form.AddConditionRow(name, path);

    public EditorActionFormSnapshot AddConditionGroup(string name, int[] path)
        => form.AddConditionGroup(name, path);

    public EditorActionFormSnapshot RemoveConditionNode(string name, int[] path)
        => form.RemoveConditionNode(name, path);

    public EditorActionFormSnapshot SetConditionRow(string name, int[] path, string field, string value)
        => form.SetConditionRow(name, path, field, value);

    public EditorActionFormSnapshot SetConditionJoin(string name, int[] path, string value)
        => form.SetConditionJoin(name, path, value);

    public EditorPickRequest? PreparePick(string name, int index, string mode)
        => form.PreparePick(name, index, mode);

    public EditorActionFormSnapshot ApplyPick(EditorPickRequest request, EditorPickResult result)
        => form.ApplyPick(request, result);

    public EditorLookRequest PrepareLook(IDeviceLayer devices, string name, string mode)
        => form.PrepareLook(devices, name, mode);

    public EditorActionFormSnapshot ApplyLook(EditorLookRequest request, EditorLookResult result)
        => form.ApplyLook(request, result);
}

/// <summary>The catalogue the page and the form share; kept off the editing session class.</summary>
internal static class ActionFormCatalogue
{
    public static IReadOnlyList<EditorActionSnapshot> Actions()
        => [.. ActionCatalog.RunnableActions.Select(ActionSnapshot)];

    public static IReadOnlyList<EditorActionCategorySnapshot> ActionCategories()
        => [.. ActionCategoryPresentation.BasicCategories().Select(choice =>
            new EditorActionCategorySnapshot(choice.Value?.ToString(), choice.Label, choice.Short))];

    public static IReadOnlyList<EditorValueFunctionSnapshot> ValueFunctions
        => [.. Expression.Functions.Select(function => new EditorValueFunctionSnapshot(
            function.Name,
            function.Signature,
            function.Description,
            Strings.Get("Expr.Group." + function.Group, function.Group)))];

    public static IReadOnlyList<EditorVariableTypeSnapshot> VariableTypes
        => [.. WhaleGenie.Models.VariableTypes.Declarable.Select(kind => new EditorVariableTypeSnapshot(
            WhaleGenie.Models.VariableTypes.Name(kind),
            Strings.Get($"Variable.Type.{WhaleGenie.Models.VariableTypes.Name(kind)}",
                WhaleGenie.Models.VariableTypes.Name(kind))))];

    public static IReadOnlyList<EditorConditionCompareSnapshot> ConditionCompares
        => [.. Condition.CompareChoices.Select(choice => new EditorConditionCompareSnapshot(
            choice.Compare.ToString(), choice.Label))];

    public static IReadOnlyList<EditorTriggerKindSnapshot> TriggerKindOptions
        => [.. TriggerKinds.Editable.Select(kind => new EditorTriggerKindSnapshot(
            kind.ToString(), TriggerKinds.Text(kind)))];

    public static IReadOnlyList<EditorValueChoiceSnapshot> SystemValueChoices
        => [.. VariableChoices.For([], []).Select(ChoiceSnapshot)];

    private static EditorActionSnapshot ActionSnapshot(ActionDefinition action)
    {
        var category = ActionCategoryPresentation.PickerCategory(action.Category);
        var categoryLabel = Strings.Get($"Add.Category.{category}", category.ToString());
        var categoryShort = Strings.Get($"Add.Category.{category}.short", categoryLabel);
        string group;
        string groupLabel;
        int groupRank;
        if (category == ActionCategory.Control)
        {
            group = ActionCategoryPresentation.FlowGroup(action.Key);
            groupLabel = Strings.Get($"Palette.Flow.{group}", group);
            groupRank = ActionCategoryPresentation.FlowGroupRank(group);
        }
        else
        {
            group = action.Group;
            groupLabel = group.Length == 0
                ? Strings.Get("Palette.Group.Other")
                : Strings.Get($"Palette.Group.{group}", group);
            groupRank = int.MaxValue;
            var order = ActionCategoryPresentation.BasicGroups(category);
            for (var index = 0; index < order.Count; index++)
            {
                if (string.Equals(order[index], group, StringComparison.Ordinal))
                {
                    groupRank = index;
                    break;
                }
            }
        }

        return new EditorActionSnapshot(action.Key, action.LocalName, category.ToString(),
            categoryLabel, categoryShort, group, groupLabel, groupRank, action.LocalDescription,
            [.. action.Parameters
                .Where(parameter => parameter.Kind != ActionParameterKind.Steps)
                .Select(parameter => new EditorActionParameterSnapshot(
                    parameter.Name,
                    parameter.LocalLabel,
                    parameter.Kind.ToString(),
                    parameter.Required,
                    parameter.Placeholder,
                    [.. parameter.OptionChoices.Select(choice => new EditorChoiceSnapshot(
                        choice.Value, choice.Display))]))]);
    }

    private static EditorValueChoiceSnapshot ChoiceSnapshot(VariableChoice choice)
        => new(choice.Name,
            choice.Type is { } type ? WhaleGenie.Models.VariableTypes.Name(type) : "text",
            choice.Origin.ToString(),
            choice.Source,
            choice.Description,
            choice.Group.ToString(),
            choice.Display,
            choice.IsPersistent);
}