using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Storage;

namespace WhaleGenie.Bridge;

/// <summary>
/// The action popup's host side for a graph node. The page sends the graph it is showing; this
/// turns it into the step tree the editing layer works on, opens the form for one node and hands
/// the confirmed step back as the node fields the page writes. One form is open at a time.
/// </summary>
internal sealed partial class GraphNodeFormBridge(
    ProjectWorkspace workspace,
    IDeviceLayer? devices = null,
    IEditorSettings? settings = null,
    IPublicLibraryStore? publicLibrary = null,
    IEditorPickerHost? pickers = null,
    IEditorWindowAside? aside = null,
    IEditorBrowserTestHost? browserTests = null,
    IEditorElementTestHost? elementTests = null) : IBridgeHandler
{
    private readonly IPublicLibraryStore? _publicLibrary = publicLibrary;

    // The desktop hosts the old editor window provided: the picker overlay, the window that steps
    // aside and the two flashers that show whether a pick took the right thing. A run without a
    // window registers none of them, so every handler that needs one answers what it always
    // answered when its host was missing.
    private sealed record DesktopHosts(
        IEditorPickerHost? Pickers = null,
        IEditorWindowAside? Aside = null,
        IEditorBrowserTestHost? BrowserTests = null,
        IEditorElementTestHost? ElementTests = null);

    private readonly DesktopHosts Hosts = new(pickers, aside, browserTests, elementTests);

    private ActionFormBridgeSession? _session;

    public void Register(BridgeServer server)
    {
        server.Register("editor.actionOpen", ActionOpen);
        server.Register("editor.action", ActionCommand);
        server.Register("editor.actionConfirm", ActionConfirm);
        server.Register("editor.actionCancel", _ => Task.FromResult<object?>(ActionCancel()));
        server.Register("editor.actionPick", ActionPick);
        server.Register("editor.actionLook", ActionLook);
        server.Register("editor.actionRun", ActionRun);
        server.Register("editor.actionKeyPad", ActionKeyPad);
        server.Register("editor.actionWindowPreview", ActionWindowPreview);
        server.Register("editor.actionWindowPick", ActionWindowPick);
        server.Register("editor.actionTestBrowser", ActionTestBrowser);
        server.Register("editor.actionTestElement", ActionTestElement);
        server.Register("editor.actionTestNarrow", ActionTestNarrow);
        server.Register("editor.value", ValueAction);
        server.Register("editor.condition", ConditionAction);
        server.Register("editor.sessionActions", _ => Task.FromResult<object?>(Actions()));
    }

    /// <summary>
    /// Opens the form for a node of the graph the page sent, or for a new step of a given type.
    /// The graph becomes a temporary macro the project does not hold: its declarations come from
    /// the project macro of the same name when there is one, so the form's choices are the real ones.
    /// </summary>
    private Task<object?> ActionOpen(JsonElement parameters)
    {
        var graph = ReadGraph(parameters);
        var name = OptionalString(parameters, "macro") ?? "graph";
        var draft = new MacroItem { Name = name };
        var stepId = OptionalString(parameters, "nodeId");
        if (stepId is { Length: > 0 })
        {
            var node = graph.Nodes.FirstOrDefault(candidate =>
                string.Equals(candidate.Id, stepId, StringComparison.Ordinal));
            if (node is not null)
            {
                draft.Steps.Add(MacroGraphSteps.ToStep(node));
            }
        }
        var project = workspace.Macros.FirstOrDefault(candidate =>
            string.Equals(candidate.Name.Trim(), name.Trim(), StringComparison.OrdinalIgnoreCase));
        if (project is not null)
        {
            draft.Parameters.AddRange(project.Parameters);
            draft.Results.AddRange(project.Results);
            draft.Locals.AddRange(project.Locals);
        }

        var session = ActionFormBridgeSession.OpenDraft(workspace, draft, devices, settings);
        var type = OptionalString(parameters, "type");
        try
        {
            var form = stepId is { Length: > 0 }
                ? session.OpenStepDraft(stepId)
                : type is { Length: > 0 }
                    ? session.OpenActionDraft(type, OptionalString(parameters, "parentId") ?? string.Empty,
                        OptionalString(parameters, "list") ?? string.Empty)
                    : throw new BridgeFailureException(BridgeErrors.BadArgument,
                        Strings.Get("Bridge.EditorNeedsStep"));
            _session = session;
            return Task.FromResult<object?>(WithProvided(session.ActionForm, graph, stepId));
        }
        catch (InvalidOperationException error)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, error.Message);
        }
    }

    /// <summary>
    /// The form with every parameter a data edge feeds marked as provided. The draft is a step
    /// tree and holds no edges: without the mark a required parameter the graph feeds reads as
    /// empty, and the form refuses to confirm a node nobody could fill in here.
    /// </summary>
    private static EditorActionFormSnapshot WithProvided(ActionFormBridgeDraft session, MacroGraph graph,
        string? nodeId)
    {
        if (nodeId is not { Length: > 0 })
        {
            return session.Snapshot();
        }

        var fed = graph.Edges
            .Where(edge => edge.Kind == GraphFields.Data && edge.To.Node == nodeId
                && edge.To.Port.StartsWith("param:", StringComparison.Ordinal))
            .Select(edge => edge.To.Port["param:".Length..])
            .ToHashSet(StringComparer.Ordinal);
        return session.MarkProvided(fed);
    }

    /// <summary>
    /// Confirms the draft and answers with the node fields the page replaces its node with. A form
    /// that cannot be saved is refused with its own words, and stays open.
    /// </summary>
    private Task<object?> ActionConfirm(JsonElement parameters)
    {
        var form = Required().ActionForm;
        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("fields", out var fields)
            && fields.ValueKind == JsonValueKind.Object)
        {
            form.ApplyFields(fields.EnumerateObject().ToDictionary(
                field => field.Name,
                field => (IReadOnlyDictionary<string, string>)field.Value.EnumerateObject().ToDictionary(
                    entry => entry.Name,
                    entry => entry.Value.ValueKind == JsonValueKind.String
                        ? entry.Value.GetString() ?? string.Empty
                        : entry.Value.ToString())));
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("windows", out var windows)
            && windows.ValueKind == JsonValueKind.Object)
        {
            foreach (var window in windows.EnumerateObject())
            {
                var rule = window.Value.TryGetProperty("rule", out var writtenRule)
                    && writtenRule.ValueKind == JsonValueKind.String
                        ? writtenRule.GetString()
                        : null;
                if (rule is not null)
                {
                    form.ApplyWindowRule(window.Name, rule);
                    continue;
                }

                form.ApplyWindow(window.Name,
                    window.Value.TryGetProperty("choice", out var choice) ? choice.ToString() : string.Empty,
                    window.Value.TryGetProperty("value", out var value) ? value.ToString() : string.Empty);
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("calls", out var calls)
            && calls.ValueKind == JsonValueKind.Object)
        {
            foreach (var call in calls.EnumerateObject())
            {
                bool? given = call.Value.TryGetProperty("given", out var isGiven)
                    && isGiven.ValueKind is JsonValueKind.True or JsonValueKind.False
                        ? isGiven.GetBoolean()
                        : null;
                string? value = call.Value.TryGetProperty("value", out var written)
                    && written.ValueKind == JsonValueKind.String
                        ? written.GetString()
                        : null;
                form.ApplyCallArgument(call.Name, given, value);
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("conditions", out var conditions)
            && conditions.ValueKind == JsonValueKind.Array)
        {
            foreach (var condition in conditions.EnumerateArray())
            {
                var path = condition.TryGetProperty("path", out var writtenPath)
                    && writtenPath.ValueKind == JsonValueKind.Array
                        ? writtenPath.EnumerateArray().Select(item => item.GetInt32()).ToArray()
                        : [];
                form.ApplyCondition(
                    condition.TryGetProperty("kind", out var kind) ? kind.GetString() ?? string.Empty : string.Empty,
                    condition.TryGetProperty("name", out var name) ? name.GetString() ?? string.Empty : string.Empty,
                    path,
                    condition.TryGetProperty("field", out var field) ? field.GetString() ?? string.Empty : string.Empty,
                    condition.TryGetProperty("value", out var value) ? value.GetString() ?? string.Empty : string.Empty,
                    condition.TryGetProperty("join", out var join) ? join.GetString() ?? string.Empty : string.Empty);
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("rowOps", out var rowOps)
            && rowOps.ValueKind == JsonValueKind.Array)
        {
            foreach (var operation in rowOps.EnumerateArray())
            {
                form.ApplyRowOperation(
                    operation.TryGetProperty("kind", out var kind) ? kind.GetString() ?? string.Empty : string.Empty,
                    operation.TryGetProperty("name", out var name) ? name.GetString() ?? string.Empty : string.Empty,
                    operation.TryGetProperty("index", out var index) && index.TryGetInt32(out var rowIndex) ? rowIndex : 0,
                    operation.TryGetProperty("by", out var by) && by.TryGetInt32(out var moveBy) ? moveBy : 0);
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("branches", out var branches)
            && branches.TryGetInt32(out var branchCount))
        {
            form.ApplyBranches(branchCount);
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("rows", out var rows)
            && rows.ValueKind == JsonValueKind.Object)
        {
            foreach (var field in rows.EnumerateObject())
            {
                foreach (var row in field.Value.EnumerateObject())
                {
                    if (!int.TryParse(row.Name, out var index))
                    {
                        continue;
                    }

                    foreach (var cell in row.Value.EnumerateObject())
                    {
                        form.ApplyRow(field.Name, index, cell.Name, cell.Value.ToString());
                    }
                }
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("global", out var global)
            && global.ValueKind == JsonValueKind.Object)
        {
            foreach (var field in global.EnumerateObject())
            {
                form.ApplyGlobal(field.Name, field.Value.ToString());
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("meta", out var meta)
            && meta.ValueKind == JsonValueKind.Object)
        {
            foreach (var entry in meta.EnumerateObject())
            {
                form.ApplyMeta(entry.Name,
                    entry.Value.TryGetProperty("value", out var written) ? written.ToString() : string.Empty,
                    entry.Value.TryGetProperty("unit", out var unit) ? unit.ToString() : string.Empty);
            }
        }

        if (parameters.ValueKind == JsonValueKind.Object
            && parameters.TryGetProperty("returns", out var returns)
            && returns.ValueKind == JsonValueKind.Object)
        {
            foreach (var row in returns.EnumerateObject())
            {
                bool? ticked = row.Value.TryGetProperty("ticked", out var tick)
                    && tick.ValueKind is JsonValueKind.True or JsonValueKind.False
                        ? tick.GetBoolean()
                        : null;
                string? name = row.Value.TryGetProperty("name", out var written)
                    && written.ValueKind == JsonValueKind.String
                        ? written.GetString()
                        : null;
                form.ApplyReturn(row.Name, ticked, name);
            }
        }
        if (!form.CanSave)
        {
            var message = form.ValidationMessage;
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                message.Length > 0 ? message : Strings.Get("Bridge.EditorNeedsField"));
        }

        var step = form.BuildStepForSave();
        var isNew = !form.IsEditing;
        _session!.ConfirmActionDraft();
        _session = null;
        return Task.FromResult<object?>(Patch(step, isNew));
    }

    private object? ActionCancel()
    {
        _session?.CancelActionDraft();
        _session = null;
        return null;
    }

    /// <summary>
    /// The confirmed step as node fields: parameters, meta and child lists. The page keeps the
    /// node's own title, position and identifier; nothing here is a data edge the form did not make.
    /// </summary>
    private static object Patch(MacroStep step, bool isNew)
    {
        var node = StepsToGraph.FromSteps([step]).Nodes[0];
        return new
        {
            isNew,
            node = new
            {
                id = node.Id,
                type = node.Type,
                @params = node.Parameters,
                meta = node.Meta,
                lists = node.Lists.ToDictionary(list => list.Key, list => list.Value.ToJson()),
            },
            feeds = Array.Empty<object>(),
        };
    }

    private ActionFormBridgeSession Required()
        => _session ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
            Strings.Get("Bridge.EditorNoSession"));

    private static MacroGraph ReadGraph(JsonElement parameters)
    {
        if (!parameters.TryGetProperty("graph", out var given)
            || given.ValueKind != JsonValueKind.Object
            || JsonNode.Parse(given.GetRawText()) is not JsonObject node)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument, "graph must be an object");
        }

        return GraphFile.Read(node);
    }

    private static string? OptionalString(JsonElement parameters, string name)
        => parameters.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string RequiredString(JsonElement parameters, string name)
        => OptionalString(parameters, name) is { Length: > 0 } value
            ? value
            : throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Format("Bridge.MissingParameter", name));

    private static bool? OptionalBool(JsonElement parameters, string name)
        => parameters.TryGetProperty(name, out var value)
            && value.ValueKind is JsonValueKind.True or JsonValueKind.False
                ? value.GetBoolean()
                : null;

    private static int? OptionalInt(JsonElement parameters, string name)
        => parameters.TryGetProperty(name, out var value) && value.TryGetInt32(out var number)
            ? number
            : null;
}
