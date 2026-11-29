using System;
using System.Globalization;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Editing;
using WhaleGenie.Localization;

namespace WhaleGenie.Bridge;

// Opening a desktop picker for one action field. The host owns the overlay; the session owns what
// the field means, so the answer is applied by the same code the form edits.
internal sealed partial class EditorSessionBridge
{
    private async Task<object?> ActionPick(JsonElement parameters)
    {
        if (_pickers is null)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Editor.PickUnavailable"));
        }

        var name = RequiredString(parameters, "name");
        var mode = RequiredString(parameters, "mode");
        var index = OptionalInt(parameters, "index") ?? -1;
        try
        {
            var session = Required().ActionForm;
            var request = session.PreparePick(name, index, mode)
                ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
                    Strings.Format("Editor.PickNeedsWindow", name));
            var result = await _pickers.PickAsync(request);
            return session.ApplyPick(request, result);
        }
        catch (InvalidOperationException error)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, error.Message);
        }
        catch (Exception error) when (error is not BridgeFailureException)
        {
            throw new BridgeFailureException(BridgeErrors.Internal, error.Message);
        }
    }

    private async Task<object?> TriggerColorPick(string triggerId)
    {
        if (_pickers is null)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Editor.PickUnavailable"));
        }

        var id = Trigger(triggerId);
        var request = new EditorPickRequest(EditorPickKind.Color, string.Empty, -1, "color",
            0, 0, 0, 0, 0, string.Empty, string.Empty, string.Empty, string.Empty,
            string.Empty, string.Empty, string.Empty, false, false, []);
        try
        {
            var result = await _pickers.PickAsync(request);
            if (result.Chosen && PixelColor.TryParse(result.Colour, out var colour))
            {
                var session = Required();
                session.SetTriggerColor(id, "hex", colour.ToHex());
                session.SetTriggerColor(id, "x", result.X.ToString(CultureInfo.InvariantCulture));
                session.SetTriggerColor(id, "y", result.Y.ToString(CultureInfo.InvariantCulture));
            }

            return Snapshot();
        }
        catch (InvalidOperationException error)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, error.Message);
        }
        catch (Exception error) when (error is not BridgeFailureException)
        {
            throw new BridgeFailureException(BridgeErrors.Internal, error.Message);
        }
    }

    private async Task<object?> ActionWindowPick(JsonElement parameters)
    {
        if (_pickers is null)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Editor.PickUnavailable"));
        }

        var request = new EditorPickRequest(EditorPickKind.Window, string.Empty, -1, "window",
            0, 0, 0, 0, 0, string.Empty, string.Empty, string.Empty,
            string.Empty, string.Empty, string.Empty, string.Empty, false, false, []);
        var result = await _pickers.PickAsync(request);
        return new
        {
            chosen = result.Chosen,
            rule = result.WindowRuleJson,
            title = result.WindowTitle,
        };
    }
}
