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
    WhaleGenie.Editor.IEditorDocuments? editor = null)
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
            if (editor is { HasOpenDocuments: true })
            {
                throw new McpFailure(McpErrors.RevisionConflict,
                    "The editor has open macro documents, so the project cannot be replaced.",
                    "Close the macro tabs in WhaleGenie, then open the draft again and apply it. " +
                    "Nothing was written.",
                    retryable: true);
            }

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
        var triggers = project.Triggers.Copy();
        return new(
            project.CurrentPath,
            project.Revision,
            macros,
            [.. project.Variables.Globals.Select(Copy)],
            triggers);
    }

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
