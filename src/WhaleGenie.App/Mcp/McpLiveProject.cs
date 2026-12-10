using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using WhaleGenie.Models;
using WhaleGenie.Projects;
using WhaleGenie.Storage;

namespace WhaleGenie.Mcp;


/// <summary>
/// The only bridge between the protocol tools and the window's project. Every read and write goes
/// through the interface thread the window owns; a run with no window passes a dispatcher that
/// answers on the calling thread.
/// </summary>
public sealed class McpLiveProject(ProjectWorkspace project, IUiDispatcher ui,
    IPackageStore packages, IProjectSaver? autoSave = null,
    WhaleGenie.Editor.GraphDocumentService? documents = null)
    : IProjectGateway
{
    public async Task<McpProjectStatus> StatusAsync()
        => await ui.InvokeAsync(() =>
            new McpProjectStatus(project.CurrentPath, project.Revision, project.IsDirty,
                project.Macros.Count));

    public async Task<McpProjectSnapshot> SnapshotAsync()
        => await ui.InvokeAsync(Snapshot);

    /// <summary>
    /// The snapshot and whether the project has unsaved changes, read in one turn of the interface
    /// thread so the two belong to the same revision. A page that said "revision 7, unsaved" from two
    /// separate reads could name a revision the dirty flag was never about.
    /// </summary>
    public async Task<(McpProjectSnapshot Snapshot, bool Dirty)> ReadAsync()
        => await ui.InvokeAsync(() => (Snapshot(), project.IsDirty));

    /// <summary>
    /// Writes a draft back into the project, but only if the project has not moved since the
    /// snapshot. Returns the new revision.
    /// </summary>
    public async Task<int> ApplyAsync(McpProjectSnapshot basis,
        IReadOnlyList<MacroItem> macros, IReadOnlyList<VariableDefinition> globals)
        => await ApplyAsync(basis, macros, basis.Triggers, globals);

    public async Task<int> ApplyAsync(McpProjectSnapshot basis,
        IReadOnlyList<MacroItem> macros, ProjectTriggers triggers,
        IReadOnlyList<VariableDefinition> globals)
        => await ui.InvokeAsync(() =>
        {
            RefuseOpenInEditor(macros);

            if (project.Revision != basis.Revision)
            {
                throw new McpFailure(McpErrors.RevisionConflict,
                    "The project changed in WhaleGenie while this draft was open.",
                    "The person edited the project in the window; open the project again and re-apply the change." +
                    " Nothing was written.",
                    retryable: true, details: new { basis = basis.Revision, now = project.Revision });
            }

            project.ApplyDraft(macros, triggers, globals);
            McpAudit.Note("project.apply", $"{macros.Count} macros, revision {project.Revision}");
            return project.Revision;
        });

    /// <summary>
    /// Writes the project's current package. The old file is kept as .bak by the package writer
    /// itself, so this path and the window's own Save behave the same way.
    /// </summary>
    public async Task GuardAsync(IReadOnlyList<MacroItem> macros)
        => await ui.InvokeAsync(() =>
        {
            RefuseOpenInEditor(macros);
            return true;
        });

    private void RefuseOpenInEditor(IReadOnlyList<MacroItem> macros)
    {
            // The graph page may have this macro open. What it shows is what the person is working
            // on: unsaved changes there are theirs to keep or drop, and a body the page does not
            // show would come back the next time the page saves. Either way the draft waits.
            if (documents is { HasDocument: true, Macro: { } open }
                && macros.FirstOrDefault(macro => SameName(macro.Name, open.Name)) is { } shown
                && (documents.IsDirty || documents.IsNew || !Same(shown.Graph, documents.Current)))
            {
                var unsaved = documents.IsDirty;
                throw new McpFailure(McpErrors.OpenInEditor,
                    unsaved
                        ? "The graph page holds unsaved changes for this macro, so the draft was not written."
                        : documents.IsNew
                            ? "The graph page has a new macro with this name open, so the draft was not written."
                            : "The graph page has this macro open with a different body, so the draft was not written.",
                    unsaved
                        ? "Save the changes in the graph page, open the project again and apply the draft. Nothing was written."
                        : "Close the macro in the graph page, open the project again and apply the draft. Nothing was written.",
                    retryable: true, details: new { macro = open.Name, unsaved });
            }
    }

    public async Task<string> SaveAsync()
    {
        // The window's own Save is behind the same writer: two writers of one package can replace
        // each other's temporary file, and a tool that saved beside a quiet write would make that
        // possible. A run with no window has no auto-save service and keeps its own path.
        if (autoSave is not null)
        {
            var saved = await autoSave.SaveAsync();
            if (!saved.Ok)
            {
                throw new McpFailure(McpErrors.Internal,
                    "The project could not be saved: " + (saved.Error?.Message ?? "unknown error"),
                    "The file may be open in another program, or the folder may be read-only. " +
                    "Nothing in the project was changed; try saving again.",
                    retryable: true);
            }

            McpAudit.Note("project.save", project.CurrentPath ?? string.Empty);
            return project.CurrentPath ?? string.Empty;
        }

        // The copy is made on the interface thread; the zip is written on a worker so a large
        // project does not freeze the window; the clean flag goes back on the interface thread.
        var plan = await ui.InvokeAsync(() => project.PrepareSave()
            ?? throw new McpFailure(McpErrors.NoPackagePath,
                "The project has no package path yet, so there is nothing to save to.",
                "Ask the person to save the project once in WhaleGenie, or to choose a location when MCP starts."));

        var write = await packages.WriteAsync(PackageWriteRequest.From(plan))
            .ConfigureAwait(false);
        if (!write.Ok)
        {
            throw new McpFailure(McpErrors.Internal,
                "The project could not be saved: " + (write.Error?.Message ?? write.Message ?? "unknown error"),
                "The file may be open in another program, or the folder may be read-only. " +
                "Nothing in the project was changed; try saving again.",
                retryable: true);
        }

        await ui.InvokeAsync(() =>
        {
            project.MarkSaved(plan);
            return true;
        });

        McpAudit.Note("project.save", plan.Path);
        return plan.Path;
    }

    private McpProjectSnapshot Snapshot()
    {
        // The draft speaks the shape the file does: a graph. ToJson turns a macro that still holds
        // only a step tree into its graph, so a client reads one body whatever the project holds.
        var macros = project.Macros.Select(macro => MacroItem.FromJson(macro.ToJson())).ToList();

        // What the graph page holds and has not saved is what the person is looking at. A draft that
        // could not see it would answer with a body that is already out of date.
        if (documents is { HasDocument: true, IsDirty: true, Macro: { } open }
            && macros.FirstOrDefault(macro => SameName(macro.Name, open.Name)) is { } shown)
        {
            shown.Graph = GraphFile.Read(documents.Current.ToJson());
            shown.Steps.Clear();
            shown.Steps.AddRange(MacroGraphSteps.ToSteps(shown.Graph));
        }

        var triggers = project.Triggers.Copy();
        return new(
            project.CurrentPath,
            project.Revision,
            macros,
            [.. project.Variables.Globals.Select(Copy)],
            triggers);
    }

    private static bool SameName(string left, string right)
        => string.Equals(left.Trim(), right.Trim(), StringComparison.OrdinalIgnoreCase);

    private static bool Same(MacroGraph left, MacroGraph right)
        => string.Equals(left.ToJson().ToJsonString(), right.ToJson().ToJsonString(), StringComparison.Ordinal);

    private static VariableDefinition Copy(VariableDefinition variable)
        => new()
        {
            Name = variable.Name,
            Scope = VariableScope.Global,
            Type = variable.Type,
            Description = variable.Description,
            Default = variable.Default,
        };
}
