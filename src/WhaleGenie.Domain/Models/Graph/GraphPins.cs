using System;
using System.Linq;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;

namespace WhaleGenie.Models;

/// <summary>
/// Which parameters of a node carry an input pin, and which may. A pin is where another action's
/// return value arrives. The catalogue decides both: a place, a rectangle, a window rule and a
/// region carry one by default; any other parameter a result of the catalogue could feed may be
/// given one. The browser's graph-pins.ts decides the same way from the same catalogue.
/// </summary>
public static class GraphPins
{
    /// <summary>Whether the parameter carries an input pin without the node asking for one.</summary>
    public static bool HasDefaultPin(ActionParameterSemantics parameter)
        => parameter.Shape is ActionValueShape.Point or ActionValueShape.Rect or ActionValueShape.WindowRule
            || IsRegion(parameter);

    /// <summary>
    /// Whether a value of this result type may flow into the parameter. Shapes agree, a text and a
    /// choice stand in for each other, and a record may flow into the shapes that are themselves
    /// written as a record — a point, a rectangle, a window rule and a region — because whether
    /// one fits is only known from the fields it carries, and those are read by the step that
    /// receives the value when it runs: a record that does not fit fails that step with the
    /// engine's own refusal.
    /// </summary>
    public static bool TypesFit(ValueKind result, ActionParameterSemantics parameter)
    {
        var left = result.ToString();
        var right = parameter.Shape.ToString();
        return string.Equals(left, right, StringComparison.Ordinal)
            || (left == "Text" && right == "Choice")
            || (left == "Choice" && right == "Text")
            || (result is ValueKind.Record
                && (parameter.Shape is ActionValueShape.Point or ActionValueShape.Rect
                        or ActionValueShape.WindowRule
                    || IsRegion(parameter)));
    }

    /// <summary>
    /// Whether any result of the catalogue could feed the parameter: what a pin may be turned on
    /// for.
    /// </summary>
    public static bool TakesAReturn(ActionParameterSemantics parameter)
        => ActionSemanticsCatalog.All
            .SelectMany(action => action.Returns)
            .Any(result => TypesFit(result.Type, parameter));

    /// <summary>A region is a row table the region picker fills; it reads a record the way a rectangle does.</summary>
    private static bool IsRegion(ActionParameterSemantics parameter)
        => parameter.Shape == ActionValueShape.Rows && parameter.Picker == ActionPickerKind.Region;
}
