using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.ActionForm;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Projects;
using WhaleGenie.Storage;

namespace WhaleGenie.Bridge;

/// <summary>
/// The graph document over the thin bridge. It carries the current graph and a revision; a loose
/// graph file and a macro's own body are both documents here, and the macro commands write the
/// edited graph back to the package that carries it.
/// </summary>
internal sealed partial class GraphSessionBridge(
    GraphDocumentService graphs,
    ProjectWorkspace? workspace = null,
    ProjectFileService? files = null,
    IPackageStore? packages = null,
    IGraphPickerHost? pickers = null,
    IDeviceLayer? devices = null,
    IEditorSettings? settings = null,
    IPublicLibraryStore? publicLibrary = null) : IBridgeHandler
{
    public void Register(IBridgeDispatcher server)
    {
        server.Register("graph.snapshot", _ => Task.FromResult<object?>(Snapshot()));
        server.Register("graph.triggers", _ => Task.FromResult<object?>(Triggers()));
        server.Register("graph.trigger", Trigger);
        server.Register("graph.variables", _ => Task.FromResult<object?>(Variables()));
        server.Register("graph.settings", _ => Task.FromResult<object?>(Settings()));
        server.Register("graph.setting", Setting);
        server.Register("graph.apply", Apply);
        server.Register("graph.open", Open);
        server.Register("graph.save", Save);
        server.Register("graph.openMacro", OpenMacro);
        server.Register("graph.saveMacro", SaveMacro);
        server.Register("graph.actions", _ => Task.FromResult<object?>(Actions()));
        server.Register("graph.current", Current);
        server.Register("graph.value", Value);
        server.Register("graph.pick", Pick);
        server.Register("graph.record", Record);
        server.Register("graph.subflows", _ => Task.FromResult<object?>(Subflows()));
        server.Register("graph.subflow", Subflow);
    }

    /// <summary>
    /// The actions a new macro may use, each with the name, description and grouping the current
    /// language gives it. Hidden and retired actions are not in the list: the palette offers what a
    /// new macro may use.
    /// </summary>
    private static ActionCatalogue Actions() => new(
        [.. ActionCatalog.RunnableActions.Select(Display)]);

    /// <summary>One catalogue row: the words a person reads and where the action library lists it.</summary>
    private static ActionDisplayEntry Display(ActionDefinition action)
    {
        var category = ActionCategoryPresentation.PickerCategory(action.Category);
        var categoryLabel = Strings.Get($"Add.Category.{category}", category.ToString());
        var flow = category == ActionCategory.Control;
        var group = flow ? ActionCategoryPresentation.FlowGroup(action.Key) : action.Group;
        var groupLabel = flow
            ? Strings.Get($"Palette.Flow.{group}", group)
            : group.Length == 0
                ? Strings.Get("Palette.Group.Other")
                : Strings.Get($"Palette.Group.{group}", group);
        return new ActionDisplayEntry(
            action.Key,
            action.LocalName,
            group,
            action.LocalDescription,
            category.ToString(),
            categoryLabel,
            Strings.Get($"Add.Category.{category}.short", categoryLabel),
            ActionCategoryPresentation.BasicCategoryRank(category),
            groupLabel,
            GroupRank(flow, category, group));
    }

    /// <summary>Where a section sits inside its dock; a group the tables never named comes last.</summary>
    private static int GroupRank(bool flow, ActionCategory category, string group)
    {
        if (flow)
        {
            return ActionCategoryPresentation.FlowGroupRank(group);
        }

        var order = ActionCategoryPresentation.BasicGroups(category);
        for (var index = 0; index < order.Count; index++)
        {
            if (string.Equals(order[index], group, StringComparison.Ordinal))
            {
                return index;
            }
        }

        return int.MaxValue;
    }

    private object Snapshot() => new
    {
        documentId = graphs.Macro?.Name ?? "graph",
        revision = graphs.Revision,
        graph = graphs.Current.ToJson(),
        macro = graphs.Macro?.Name ?? string.Empty,
        packagePath = graphs.PackagePath ?? string.Empty,
    };

    private Task<object?> Open(JsonElement parameters)
    {
        graphs.LoadFromFile(Path(parameters));
        return Task.FromResult<object?>(Snapshot());
    }

    private Task<object?> Save(JsonElement parameters)
    {
        Adopt(parameters);
        graphs.SaveToFile(Path(parameters));
        return Task.FromResult<object?>(new { revision = graphs.Revision });
    }

    /// <summary>
    /// Opens a macro body by project name or by package path. A package path is read without
    /// replacing the open project, so a page can edit one macro out of a package it was handed.
    /// </summary>
    private async Task<object?> OpenMacro(JsonElement parameters)
    {
        var name = Given(parameters, "name");
        var path = Given(parameters, "path");
        var wanted = Given(parameters, "macro");

        if (path is { Length: > 0 } packagePath && IsPackagePath(packagePath))
        {
            await OpenFromPackage(packagePath, wanted ?? name);
            return Snapshot();
        }

        var locator = wanted ?? name ?? path;
        if (workspace is not null && locator is { Length: > 0 } wantedName)
        {
            var macro = workspace.Macros.FirstOrDefault(candidate =>
                string.Equals(candidate.Name.Trim(), wantedName.Trim(),
                    StringComparison.OrdinalIgnoreCase));
            if (macro is not null)
            {
                EnsureGraph(macro);
                graphs.LoadMacro(macro, workspace.CurrentPath);
                return Snapshot();
            }
        }

        throw new BridgeFailureException(BridgeErrors.NoSuchMacro,
            Strings.Format("Bridge.NoSuchMacro", locator ?? string.Empty));
    }

    private async Task OpenFromPackage(string path, string? wanted)
    {
        var store = packages ?? throw new BridgeFailureException(BridgeErrors.PackageOpenFailed,
            Strings.Format("Bridge.PackageOpenFailed", System.IO.Path.GetFileName(path),
                Strings.Get("Bridge.BadArgument")));

        var read = await store.ReadAsync(path, MacroPackage.AssetFolderFor(path));
        if (!read.Ok || read.Value is null)
        {
            throw new BridgeFailureException(BridgeErrors.PackageOpenFailed,
                Strings.Format("Bridge.PackageOpenFailed", System.IO.Path.GetFileName(path),
                    read.Message ?? read.Error?.Message ?? string.Empty));
        }

        var macro = FindPackageMacro(read.Value, wanted, path);
        EnsureGraph(macro);
        graphs.LoadMacro(macro, System.IO.Path.GetFullPath(path));
    }

    /// <summary>
    /// Writes the page's graph back to the macro it came from: the open project's macro when that
    /// is the one on the page, or a single macro inside a package path when the page opened one.
    /// </summary>
    private async Task<object?> SaveMacro(JsonElement parameters)
    {
        Adopt(parameters);
        var graph = graphs.Current;
        var name = Given(parameters, "name") ?? graphs.Macro?.Name ?? string.Empty;
        RefuseInvalid(graph, name);

        var target = Given(parameters, "path");
        if (workspace is not null && graphs.IsNew && graphs.Macro is { } fresh)
        {
            // A macro the page started arrives in the project now, with the entries it was given.
            fresh.Graph = Clone(graph);
            workspace.AddMacro(fresh, PendingEntries);
            StorePendingHotkeys();
            PendingEntries.Clear();
            graphs.LoadMacro(fresh, workspace.CurrentPath);
            return await SaveProjectMacro(workspace, target ?? workspace.CurrentPath, fresh.Name);
        }

        if (workspace is not null && graphs.Macro is { } macro && workspace.Macros.Contains(macro))
        {
            EnsureGraph(macro);
            macro.Graph = Clone(graph);
            workspace.ReplaceMacro(macro, macro);
            return await SaveProjectMacro(workspace, target ?? workspace.CurrentPath, name);
        }

        if (graphs.Macro is { } packaged)
        {
            return await SavePackageMacro(graphs.PackagePath ?? target, name, graph);
        }

        return await SaveNewPackage(target, name, graph);
    }

    private async Task<object?> SaveProjectMacro(ProjectWorkspace project, string? path, string name)
    {
        if (files is null || path is not { Length: > 0 })
        {
            throw new BridgeFailureException(BridgeErrors.NeedsPath,
                Strings.Get("Bridge.SaveMacroNeedsPath"));
        }

        var saved = await files.SaveAsync(project, path);
        if (!saved.Ok)
        {
            throw new BridgeFailureException(BridgeErrors.PackageSaveFailed,
                Strings.Format("Bridge.PackageSaveFailed", System.IO.Path.GetFileName(path),
                    saved.Error?.Message ?? string.Empty));
        }

        graphs.MarkSaved();

        return new { revision = graphs.Revision, macro = name, path };
    }

    private async Task<object?> SavePackageMacro(string? path, string name, MacroGraph graph)
    {
        if (path is not { Length: > 0 } packagePath)
        {
            throw new BridgeFailureException(BridgeErrors.NeedsPath,
                Strings.Get("Bridge.SaveMacroNeedsPath"));
        }

        var store = packages ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
            Strings.Get("Bridge.TransferNeedsPath"));

        var read = await store.ReadAsync(packagePath, MacroPackage.AssetFolderFor(packagePath));
        if (!read.Ok || read.Value is null)
        {
            throw new BridgeFailureException(BridgeErrors.PackageOpenFailed,
                Strings.Format("Bridge.PackageOpenFailed",
                    System.IO.Path.GetFileName(packagePath), read.Message ?? string.Empty));
        }

        var macro = FindPackageMacro(read.Value, graphs.Macro?.Name ?? name, packagePath);
        EnsureGraph(macro);
        macro.Graph = Clone(graph);
        await WritePackage(store, packagePath, read.Value, name);
        graphs.LoadMacro(macro, System.IO.Path.GetFullPath(packagePath));
        return new { revision = graphs.Revision, macro = name, path = packagePath };
    }

    private async Task<object?> SaveNewPackage(string? path, string name, MacroGraph graph)
    {
        if (path is not { Length: > 0 } packagePath)
        {
            throw new BridgeFailureException(BridgeErrors.NeedsPath,
                Strings.Get("Bridge.SaveMacroNeedsPath"));
        }

        var store = packages ?? throw new BridgeFailureException(BridgeErrors.BadArgument,
            Strings.Get("Bridge.TransferNeedsPath"));

        // A new macro is written as a package of its own; replacing an existing one would drop
        // every macro in it, so a path that is taken is refused rather than overwritten.
        if (File.Exists(packagePath))
        {
            throw new BridgeFailureException(BridgeErrors.PackageSaveFailed,
                Strings.Format("Bridge.NewMacroPackageExists", System.IO.Path.GetFileName(packagePath)));
        }

        // A package written for one new macro names it after the file when nobody said otherwise.
        var macro = new MacroItem
        {
            Name = name.Length > 0 ? name : System.IO.Path.GetFileNameWithoutExtension(packagePath),
        };
        macro.Graph = Clone(graph);
        await store.WriteAsync(new PackageWriteRequest(packagePath, [macro],
            new ProjectTriggers(), [], AppVersion.Text, MacroPackage.AssetFolderFor(packagePath)));
        graphs.LoadMacro(macro, System.IO.Path.GetFullPath(packagePath));
        return new { revision = graphs.Revision, macro = macro.Name, path = packagePath };
    }

    private async Task WritePackage(IPackageStore store, string path, PackageContents contents,
        string name)
    {
        var write = await store.WriteAsync(new PackageWriteRequest(path, contents.Macros,
            contents.Triggers, contents.Globals, AppVersion.Text,
            MacroPackage.AssetFolderFor(path),
            contents.Library.Count == 0 ? null : contents.Library));
        if (!write.Ok)
        {
            throw new BridgeFailureException(BridgeErrors.PackageSaveFailed,
                Strings.Format("Bridge.PackageSaveFailed", System.IO.Path.GetFileName(path),
                    write.Message ?? write.Error?.Message ?? string.Empty));
        }
    }

    private static MacroItem FindPackageMacro(PackageContents contents, string? wanted, string path)
    {
        var candidates = new[] { wanted, System.IO.Path.GetFileNameWithoutExtension(path) };
        foreach (var candidate in candidates)
        {
            if (candidate is not { Length: > 0 })
            {
                continue;
            }

            var found = contents.Macros.FirstOrDefault(macro =>
                string.Equals(macro.Name.Trim(), candidate.Trim(),
                    StringComparison.OrdinalIgnoreCase));
            if (found is not null)
            {
                return found;
            }
        }

        return contents.Macros.FirstOrDefault()
            ?? throw new BridgeFailureException(BridgeErrors.NoSuchMacro,
                Strings.Format("Bridge.NoSuchMacro", wanted ?? string.Empty));
    }

    private static void RefuseInvalid(MacroGraph graph, string name)
    {
        var problems = GraphValidator.Validate(graph);
        if (problems.Count > 0)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Format("Package.GraphInvalid", name, problems[0].Code, problems[0].Detail));
        }
    }

    /// <summary>
    /// A macro whose body is still a step tree has no graph to open and none to write back: saving a
    /// graph over it would drop its steps, so both are refused with words that say so rather than
    /// answered with an empty graph.
    /// </summary>
    /// <summary>
    /// A macro that still holds only a step tree becomes its graph the first time the page opens
    /// or writes it: a recording or an import is edited as a graph like anything else.
    /// </summary>
    private static void EnsureGraph(MacroItem macro)
    {
        if (!macro.HasGraph)
        {
            macro.Graph = StepsToGraph.FromSteps(macro.Steps);
        }
    }

    private static MacroGraph Clone(MacroGraph graph) => GraphFile.Read(graph.ToJson());

    /// <summary>
    /// The page tells the host what it is showing. The host keeps that as the current document, so it
    /// knows there is unsaved work to ask about and MCP reads the same graph the author sees.
    /// </summary>
    private Task<object?> Current(JsonElement parameters)
    {
        Adopt(parameters);
        graphs.MarkDirty();
        return Task.FromResult<object?>(new { revision = graphs.Revision });
    }

    private void Adopt(JsonElement parameters)
    {
        if (!parameters.TryGetProperty("graph", out var given)
            || given.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        var node = JsonNode.Parse(given.GetRawText()) as JsonObject
            ?? throw new BridgeFailureException(BridgeErrors.BadArgument, "graph must be an object");
        graphs.Adopt(GraphFile.Read(node));
    }

    private static bool IsPackagePath(string path)
        => path.EndsWith(MacroPackage.Extension, StringComparison.OrdinalIgnoreCase)
            || File.Exists(path);

    private static string Path(JsonElement parameters)
        => parameters.GetProperty("path").GetString()
            ?? throw new BridgeFailureException(BridgeErrors.BadArgument, "path is required");

    private static string? Given(JsonElement parameters, string name)
        => parameters.TryGetProperty(name, out var given) && given.ValueKind == JsonValueKind.String
            ? given.GetString()
            : null;

    private Task<object?> Apply(JsonElement parameters)
    {
        var baseRevision = parameters.GetProperty("baseRevision").GetInt64();
        var graphJson = JsonNode.Parse(parameters.GetProperty("graph").GetRawText()) as JsonObject
            ?? throw new BridgeFailureException(BridgeErrors.BadArgument, "graph must be an object");
        var graph = GraphFile.Read(graphJson);
        var result = graphs.Apply(graph, baseRevision);
        return Task.FromResult<object?>(new
        {
            status = result == GraphApplyResult.Applied ? "applied" : "conflict",
            revision = graphs.Revision,
        });
    }
}
