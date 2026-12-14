using System;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;
using WhaleGenie.ValueEditing;

namespace WhaleGenie.Bridge;

// Looking at the screen once, then picking an offset or a pattern of colours on that picture.
internal sealed partial class GraphNodeFormBridge
{
    private async Task<object?> ActionLook(JsonElement parameters)
    {
        if (Hosts.Pickers is not IEditorLookHost lookHost || devices is null)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Editor.PickUnavailable"));
        }

        var layer = devices;
        var window = Hosts.Aside;
        var name = RequiredString(parameters, "name");
        var mode = OptionalString(parameters, "mode") ?? "offset";
        var session = Required().ActionForm;
        try
        {
            EditorLookRequest request;
            var aside = window is null ? null : await window.StepAsideAsync(layer.Screen);
            try
            {
                request = await Task.Run(() => session.PrepareLook(layer, name, mode));
            }
            finally
            {
                aside?.Dispose();
            }

            var result = await lookHost.PickLookAsync(request);
            return session.ApplyLook(request, result);
        }
        catch (InvalidOperationException error)
        {
            return session.Say(error.Message, true);
        }
    }
}
