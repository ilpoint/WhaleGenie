using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Storage;

namespace WhaleGenie.Bridge;

/// <summary>
/// What a call node may name: the open project's other workflows and the public Subflows a
/// workflow can be copied in from. The open workflow itself is left out of the list — a workflow
/// that called itself would never finish — and a session with no project answers with nothing in
/// either list rather than reaching for a library the project does not have.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    internal GraphSubflowsSnapshot Subflows()
    {
        var macro = graphs.Macro;
        if (workspace is not { } project)
        {
            return new GraphSubflowsSnapshot(macro?.Name ?? string.Empty, [], []);
        }

        return new GraphSubflowsSnapshot(
            macro?.Name ?? string.Empty,
            [.. project.Macros.Where(candidate => !ReferenceEquals(candidate, macro)).Select(Workflow)],
            Public(project));
    }

    private static GraphSubflowSnapshot Workflow(MacroItem macro) => new(
        macro.Name,
        macro.Description,
        macro.Group,
        macro.Parameters.Count,
        macro.Results.Count);

    /// <summary>
    /// The project's own shelf, and the machine's public library when a store was handed in. A
    /// broken machine library must not hide the project's shelf, so its failure is swallowed.
    /// </summary>
    private IReadOnlyList<GraphPublicSubflowSnapshot> Public(ProjectWorkspace project)
    {
        var snapshots = new List<GraphPublicSubflowSnapshot>();
        snapshots.AddRange(project.Library.Select(entry => Snapshot(entry, "project")));
        if (publicLibrary is not null)
        {
            try
            {
                snapshots.AddRange(publicLibrary.Load().Select(entry => Snapshot(entry, "local")));
            }
            catch (Exception)
            {
                // A broken machine library must not hide the project's own shelf.
            }
        }

        return snapshots;
    }

    private static GraphPublicSubflowSnapshot Snapshot(PublicMacroEntry entry, string source)
        => new(entry.Id, entry.Version, entry.Macro.Name, entry.Macro.Description, source);

    /// <summary>
    /// One Subflow command. Import copies a public Subflow into the open project, where a call node
    /// can name it at once; the answer carries the name the copy was given and the list as it now
    /// stands. The project's file is not written here: the change is saved by the program's own
    /// save, like a trigger entry or a setting.
    /// </summary>
    internal Task<object?> Subflow(JsonElement parameters)
    {
        if (parameters.ValueKind != JsonValueKind.Object)
        {
            throw BadArgument();
        }

        GraphSubflowCommand command;
        try
        {
            command = parameters.Deserialize<GraphSubflowCommand>(CommandOptions) ?? throw BadArgument();
        }
        catch (JsonException)
        {
            throw BadArgument();
        }

        if (!string.Equals(command.Kind, "import", StringComparison.Ordinal))
        {
            throw BadArgument();
        }

        return Task.FromResult<object?>(Import(command));
    }

    private GraphSubflowImport Import(GraphSubflowCommand command)
    {
        if (workspace is not { } project || publicLibrary is not { } store)
        {
            throw UseFailed();
        }

        var id = command.Id?.Trim() ?? string.Empty;
        var shelf = string.Equals(command.Source?.Trim(), "project", StringComparison.OrdinalIgnoreCase);
        if (id.Length == 0)
        {
            throw UseFailed();
        }

        MacroItem copy;
        try
        {
            var entry = shelf
                ? project.Library.FirstOrDefault(candidate => Is(candidate, id, command.Version))
                : store.Load().FirstOrDefault(candidate => Is(candidate, id, command.Version));
            if (entry is null)
            {
                throw UseFailed();
            }

            // A shelf entry's pictures already sit in the project's asset folder; a machine
            // library's are copied there from the library's own, which is where its store reads
            // them from.
            var assetFolder = ImageAssets.FolderFor(project.CurrentPath);
            copy = shelf
                ? store.CopyToProject(entry, assetFolder, assetFolder)
                : store.CopyToProject(entry, assetFolder, PublicMacroLibrary.AssetFolderFor(store.Path));
        }
        catch (BridgeFailureException)
        {
            throw;
        }
        catch (Exception)
        {
            throw UseFailed();
        }

        // The project names a workflow that arrives with a name another one already has after the
        // day it arrived, so the copy is reachable by a name of its own.
        var added = project.AddMacro(copy);
        return new GraphSubflowImport(added.Name, Subflows());
    }

    /// <summary>A public Subflow by its id, and by its version when the command named one.</summary>
    private static bool Is(PublicMacroEntry entry, string id, int version)
        => string.Equals(entry.Id, id, StringComparison.Ordinal)
            && (version <= 0 || entry.Version == version);

    private static BridgeFailureException UseFailed()
        => new(BridgeErrors.Internal, Strings.Get("Library.UseFailed"));
}
