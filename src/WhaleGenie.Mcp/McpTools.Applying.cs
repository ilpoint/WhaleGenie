using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Storage;


namespace WhaleGenie.Mcp;

// What a draft would do: validating it, previewing the change, applying it, and saving the package.
public sealed partial class McpTools
{
    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_validate", ReadOnly = true,
            Title = "Check a draft"),
     Description("Checks every macro in a draft against the action catalogue, including hidden actions and each child list's childKeys, and the interface declarations. Blocking problems stop apply; hints never do. Every problem names the macro and, where there is one, the step id it came from.")]
    public Task<CallToolResult> Validate(
        [Description("The draft id.")] string draftId)
        => McpErrors.RunAsync(async () => McpErrors.Ok(
            Shape(await Ui(() => McpDraftStore.Validate(drafts.Get(draftId))))));

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_preview_apply", ReadOnly = true,
            Title = "See what apply would change"),
     Description("Says what whalegenie_apply would change, before anything is written: macros that appear, disappear or change (and for a changed one the steps that came, went, moved, or no longer say the same thing), plus the global declarations that move. The validation verdict comes with it, so one call answers whether this draft is worth applying.")]
    public Task<CallToolResult> PreviewApply(
        [Description("The draft id.")] string draftId)
        => McpErrors.RunAsync(async () =>
        {
            var draft = drafts.Get(draftId);
            var validation = await Ui(() => McpDraftStore.Validate(draft));
            var preview = await Ui(() => McpPreview.Of(draft));
            return McpErrors.Ok(new
            {
                draftId = draft.Id,
                path = draft.Basis.Path,
                revision = draft.Basis.Revision,
                applied = draft.Applied,
                ok = validation.Ok && validation.Blocking.Count == 0,
                blocking = validation.Blocking.Count,
                hints = validation.Hints.Count,
                problems = validation.Blocking.Take(5),
                preview.Totals,
                preview.Macros,
                preview.Globals,
            });
        });

    [McpAudited(Handled = true)]
    [McpServerTool(Name = "whalegenie_apply", Destructive = true,
            Title = "Apply a draft to the project"),
     Description("Writes a draft back into the open project. It refuses a draft the validator calls blocking, because a macro that cannot run is not worth putting in front of the person; pass force to write it anyway. It does not save the package.")]
    public Task<CallToolResult> Apply(
        [Description("The draft id.")] string draftId,
        [Description("Writes the draft even when validation reports blocking problems.")] bool force = false)
        => McpErrors.RunAsync(async () =>
        {
            if (RefuseWrite() is { } refused)
            {
                return refused;
            }

            var draft = drafts.Get(draftId);
            if (draft.Applied)
            {
                return McpErrors.Fail(McpErrors.AlreadyApplied, "This draft has already been applied.",
                    "Open the project again to get a fresh draft; one draft is written once.");
            }

            var validation = await Ui(() => McpDraftStore.Validate(draft));
            if (!force && validation.Blocking.Count > 0)
            {
                return McpErrors.Fail(McpErrors.DraftHasBlockingProblems,
                    $"The draft has {validation.Blocking.Count} blocking problem(s), so it was not applied.",
                    "Call whalegenie_validate, fix what it names, then apply again. Pass force when the problems are known and wanted.",
                    retryable: true,
                    details: new { problems = validation.Blocking.Take(5), total = validation.Blocking.Count });
            }

            // A draft the graph page stands in the way of is not worth a question: the person is
            // asked only about a change that can be made.
            var macros = draft.MacroSnapshot();
            await project.GuardAsync(macros);

            // The client asked to apply; the person decides. The question carries what the preview
            // says, so the answer is given with the change in front of them.
            var preview = await Ui(() => McpPreview.Of(draft));
            var request = new McpApplyRequest(Guid.NewGuid().ToString("N"), draft.Id, preview,
                validation.Blocking.Count, force);
            bool confirmed;
            using (var wait = new CancellationTokenSource(ApplyWait))
            {
                try
                {
                    confirmed = await confirm.AskAsync(request, wait.Token);
                }
                catch (OperationCanceledException)
                {
                    confirmed = false;
                }
            }

            if (!confirmed)
            {
                return McpErrors.Fail(McpErrors.ApplyNotConfirmed,
                    "Nobody confirmed the change in WhaleGenie, so the draft was not written.",
                    "The person answers in the MCP panel. Tell them what whalegenie_preview_apply says, "
                    + "then call apply again once they have.",
                    retryable: true);
            }

            var triggers = draft.Triggers.Copy();
            var globals = await Ui(() => draft.Globals.ToList());
            var revision = await project.ApplyAsync(draft.Basis, macros, triggers, globals);
            draft.MarkApplied();
            return McpErrors.Ok(new
            {
                revision,
                macros = macros.Count,
                changed = Changed(draft),
                hints = validation.Hints.Count,
            });
        });

    }
