using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Editing;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

/// <summary>
/// The right inspector of the graph page: the variables the open workflow reads and declares, and
/// the settings that belong to the workflow itself. Reading writes nothing. A loose graph file has
/// no workflow behind it, so it reads as empty, and a workflow inside a package keeps the name it
/// was given where the package is.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    /// <summary>
    /// Every variable of the open document: the ones its nodes read, the ones the workflow declares
    /// for itself, and how many it could read in all. The rows are the value window's own choices,
    /// so the inspector and the picker can never disagree about what a name is.
    /// </summary>
    internal GraphVariablesSnapshot Variables()
    {
        var choices = Choices();
        var used = choices.Where(choice => choice.Uses.Count > 0)
            .Select(Variable)
            .OrderBy(row => row.Display, StringComparer.OrdinalIgnoreCase)
            .ThenBy(row => row.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();
        var declared = choices
            .Where(choice => choice.Origin is VariableOrigin.Parameter or VariableOrigin.Result
                or VariableOrigin.DeclaredLocal)
            .Select(Variable)
            .ToList();
        return new GraphVariablesSnapshot(graphs.Macro?.Name ?? string.Empty, used, declared, choices.Count);
    }

    private static GraphVariableSnapshot Variable(VariableChoice choice) => new(
        choice.Name,
        choice.Display,
        VariableTypes.Name(choice.Type ?? ValueKind.Text),
        choice.Origin.ToString(),
        choice.Source,
        choice.Description,
        choice.IsPersistent,
        [.. choice.Uses.Select(use => new GraphVariableUseSnapshot(use.Step.Id, use.Label))]);

    /// <summary>
    /// The open workflow's own settings, read from the macro the document edits. A loose graph file
    /// has none: it reads as empty and not editable rather than as a workflow nobody can name.
    /// </summary>
    internal GraphSettingsSnapshot Settings()
    {
        if (graphs.Macro is not { } macro)
        {
            return new GraphSettingsSnapshot(string.Empty, false, false, false, string.Empty,
                string.Empty, string.Empty, string.Empty, false, 0, string.Empty, 0, [], []);
        }

        return new GraphSettingsSnapshot(
            macro.Name,
            true,
            ProjectMacro() is not null,
            graphs.IsNew,
            macro.Name,
            NameProblemOf(macro),
            macro.Description,
            macro.Group,
            macro.InputRate is null,
            macro.InputRate ?? WhaleGenie.Core.Devices.InputLimit.Usual,
            macro.ToggleKey,
            macro.DelayScale,
            [.. macro.Parameters.Select(Parameter)],
            [.. macro.Results.Select(Result)]);
    }

    /// <summary>
    /// The editor's own check of a workflow name: a workflow is called by its name, so an empty one
    /// cannot be called and a second workflow of the project answering to it would silently win.
    /// </summary>
    private string NameProblemOf(MacroItem macro)
    {
        var name = macro.Name.Trim();
        if (name.Length == 0)
        {
            return Strings.Get("Editor.Problem.EmptyMacroName");
        }

        return workspace is { } project && project.Macros.Any(other =>
            !ReferenceEquals(other, macro)
            && string.Equals(other.Name.Trim(), name, StringComparison.OrdinalIgnoreCase))
            ? Strings.Format("Editor.Problem.DuplicateMacroName", name)
            : string.Empty;
    }

    /// <summary>
    /// One declared parameter as the editor's declaration page draws it: the same projection
    /// <c>HeadlessEditorSession.CallableParameters</c> builds, read straight from the macro so that
    /// nothing here opens a session or writes into a draft.
    /// </summary>
    private static EditorMacroParameterSnapshot Parameter(MacroParameter parameter) => new(
        parameter.Name,
        VariableTypes.Name(parameter.Type),
        parameter.Required,
        Formula.Word(parameter.Default),
        parameter.Description,
        Fields(parameter.Fields),
        ActionValueForm.Value.ToString(),
        EditorValueParts.Of(parameter.Default));

    /// <summary>One declared result as the editor's declaration page draws it.</summary>
    private static EditorMacroResultSnapshot Result(MacroResult result) => new(
        result.Name,
        VariableTypes.Name(result.Type),
        result.Description,
        Fields(result.Fields));

    private static IReadOnlyList<EditorMacroFieldSnapshot> Fields(List<MacroField> fields)
        => [.. fields.Select(field => new EditorMacroFieldSnapshot(
            field.Name, VariableTypes.Name(field.Type)))];

    /// <summary>
    /// One edit of the open workflow's settings, written into the macro the document edits and
    /// answered with the settings as they now stand. Nothing is written to a file here: the change
    /// is saved with the graph by <c>graph.saveMacro</c>, like every other edit of the page.
    /// </summary>
    internal Task<object?> Setting(JsonElement parameters)
    {
        if (graphs.Macro is not { } macro || parameters.ValueKind != JsonValueKind.Object)
        {
            throw BadArgument();
        }

        GraphSettingCommand command;
        try
        {
            command = parameters.Deserialize<GraphSettingCommand>(CommandOptions) ?? throw BadArgument();
        }
        catch (JsonException)
        {
            throw BadArgument();
        }

        switch (command.Kind)
        {
            case "field":
                Field(macro, command);
                break;
            case "declaration":
                Declare(macro, command);
                break;
            default:
                throw BadArgument();
        }

        graphs.MarkDirty();
        return Task.FromResult<object?>(Settings());
    }
}
