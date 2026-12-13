using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Expressions;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

/// <summary>
/// The writes behind <c>graph.setting</c>. Every one of them changes the macro the open document
/// edits and nothing else: the same rules the editor's settings and declaration pages follow,
/// applied straight to the macro, so the page's next save carries them with the graph.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    private static int UsualLimit => WhaleGenie.Core.Devices.InputLimit.Usual;

    /// <summary>One field of the workflow itself: its name, its words, its folder and its timing.</summary>
    private void Field(MacroItem macro, GraphSettingCommand command)
    {
        var value = command.Value ?? string.Empty;
        switch (command.Field)
        {
            case "name":
                Rename(macro, value);
                break;
            case "description":
                macro.Description = value;
                break;
            case "group":
                macro.Group = value;
                break;
            case "followInputLimit":
                macro.InputRate = Flag(command) ? null : UsualLimit;
                break;
            case "inputLimit":
                {
                    var limit = Number(command);
                    if (!double.IsFinite(limit))
                    {
                        throw BadArgument();
                    }

                    macro.InputRate = (int)Math.Round(Math.Clamp(limit, 0, 999));
                    break;
                }

            case "toggleKey":
                macro.ToggleKey = value.Trim();
                break;
            case "delayScale":
                {
                    var scale = Number(command);
                    macro.DelayScale = double.IsFinite(scale) ? Math.Clamp(scale, 0.1, 10) : 1;
                    break;
                }

            default:
                throw BadArgument();
        }
    }

    /// <summary>
    /// Gives the workflow a new name. A workflow inside a package keeps the name it was written
    /// with, because that is where the package's own name is changed; an empty name or one another
    /// workflow of the project already answers to is refused with the editor's own words. The
    /// trigger entries of a workflow the project holds follow it, wheel placements included.
    /// </summary>
    private void Rename(MacroItem macro, string value)
    {
        if (ProjectMacro() is null || workspace is not { } project)
        {
            throw BadArgument();
        }

        var name = value.Trim();
        if (name.Length == 0)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Editor.Problem.EmptyMacroName"));
        }

        if (project.Macros.Any(other => !ReferenceEquals(other, macro)
            && string.Equals(other.Name.Trim(), name, StringComparison.OrdinalIgnoreCase)))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Format("Editor.Problem.DuplicateMacroName", name));
        }

        var old = macro.Name;
        macro.Name = name;
        if (graphs.IsNew)
        {
            // The entries of a macro the project does not hold yet are this bridge's own; they are
            // laid into the project under the final name when the page saves the macro.
            foreach (var entry in PendingEntries.Where(entry => string.Equals(entry.MacroName.Trim(),
                         old.Trim(), StringComparison.OrdinalIgnoreCase)))
            {
                entry.MacroName = name;
            }

            return;
        }

        // Entries are filed under the name as it was written; the bridge reads them by the trimmed
        // one, so both spellings are carried over when they differ.
        project.Triggers.RenameMacro(old.Trim(), name);
        if (!string.Equals(old, old.Trim(), StringComparison.Ordinal))
        {
            project.Triggers.RenameMacro(old, name);
        }
    }

    /// <summary>The flag a field command carries, or the word it wrote when it sent no flag.</summary>
    private static bool Flag(GraphSettingCommand command)
        => command.Flag ?? (bool.TryParse(command.Value, out var flag) ? flag : throw BadArgument());

    /// <summary>The number a field command carries, or the word it wrote when it sent no number.</summary>
    private static double Number(GraphSettingCommand command)
        => command.Number ?? (double.TryParse(command.Value, NumberStyles.Float,
            CultureInfo.InvariantCulture, out var number) ? number : throw BadArgument());

    /// <summary>One change of the parameters or the results the workflow declares.</summary>
    private static void Declare(MacroItem macro, GraphSettingCommand command)
    {
        switch (command.Family)
        {
            case "parameter":
                DeclareParameter(macro.Parameters, command);
                break;
            case "result":
                DeclareResult(macro.Results, command);
                break;
            default:
                throw BadArgument();
        }
    }

    private static void DeclareParameter(List<MacroParameter> list, GraphSettingCommand command)
    {
        var value = command.Value ?? string.Empty;
        switch (command.Action)
        {
            case "add":
                list.Add(new MacroParameter());
                break;
            case "patch":
                {
                    var parameter = list[At(command.Index, list.Count)];
                    switch (command.Field)
                    {
                        case "name":
                            parameter.Name = value.Trim();
                            break;
                        case "type":
                            parameter.Type = VariableTypes.KindOf(value);
                            break;
                        case "required":
                            parameter.Required = command.Flag
                                ?? (bool.TryParse(value, out var required) && required);
                            break;
                        case "default":
                            parameter.Default = command.Parts is { Count: > 0 }
                                ? EditorValueParts.ShapeOf(command.Parts)
                                : Formula.Text(value);
                            break;
                        case "description":
                            parameter.Description = value;
                            break;
                        default:
                            throw BadArgument();
                    }

                    break;
                }

            case "remove":
                list.RemoveAt(At(command.Index, list.Count));
                break;
            case "move":
                Move(list, command);
                break;
            case "fieldAdd":
                list[At(command.Index, list.Count)].Fields.Add(new MacroField());
                break;
            case "fieldPatch":
                PatchField(list[At(command.Index, list.Count)].Fields, command, value);
                break;
            case "fieldRemove":
                list[At(command.Index, list.Count)].Fields.RemoveAt(
                    At(command.FieldIndex, list[At(command.Index, list.Count)].Fields.Count));
                break;
            default:
                throw BadArgument();
        }
    }

    private static void DeclareResult(List<MacroResult> list, GraphSettingCommand command)
    {
        var value = command.Value ?? string.Empty;
        switch (command.Action)
        {
            case "add":
                list.Add(new MacroResult());
                break;
            case "patch":
                {
                    var result = list[At(command.Index, list.Count)];
                    switch (command.Field)
                    {
                        case "name":
                            result.Name = value.Trim();
                            break;
                        case "type":
                            result.Type = VariableTypes.KindOf(value);
                            break;
                        case "description":
                            result.Description = value;
                            break;
                        default:
                            throw BadArgument();
                    }

                    break;
                }

            case "remove":
                list.RemoveAt(At(command.Index, list.Count));
                break;
            case "move":
                Move(list, command);
                break;
            case "fieldAdd":
                list[At(command.Index, list.Count)].Fields.Add(new MacroField());
                break;
            case "fieldPatch":
                PatchField(list[At(command.Index, list.Count)].Fields, command, value);
                break;
            case "fieldRemove":
                list[At(command.Index, list.Count)].Fields.RemoveAt(
                    At(command.FieldIndex, list[At(command.Index, list.Count)].Fields.Count));
                break;
            default:
                throw BadArgument();
        }
    }

    /// <summary>Writes one field of a record declaration: what it is called and what it holds.</summary>
    private static void PatchField(List<MacroField> fields, GraphSettingCommand command, string value)
    {
        var field = fields[At(command.FieldIndex, fields.Count)];
        switch (command.Field)
        {
            case "name":
                field.Name = value.Trim();
                break;
            case "type":
                field.Type = VariableTypes.KindOf(value);
                break;
            default:
                throw BadArgument();
        }
    }

    /// <summary>
    /// Swaps one declaration with the one beside it. A place that is not in the list is refused
    /// rather than ignored: the page asked for a change and nothing would have changed.
    /// </summary>
    private static void Move<T>(List<T> list, GraphSettingCommand command)
    {
        var index = At(command.Index, list.Count);
        var target = index + command.Offset;
        if (target < 0 || target >= list.Count)
        {
            throw BadArgument();
        }

        (list[index], list[target]) = (list[target], list[index]);
    }

    private static int At(int index, int count)
        => index >= 0 && index < count ? index : throw BadArgument();
}
