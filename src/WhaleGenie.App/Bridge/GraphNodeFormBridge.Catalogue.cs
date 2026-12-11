using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Contracts;
using WhaleGenie.Editing;
using WhaleGenie.Models;
using WhaleGenie.Storage;

namespace WhaleGenie.Bridge;

// What the popup's menus are filled from: the actions, the tables every form shares, and the
// public macros a call step can name.
internal sealed partial class GraphNodeFormBridge
{
    private EditorCatalogue Actions()
        => new(
            ActionCatalog.RunnableActions.Count,
            HeadlessEditorSession.Actions(),
            HeadlessEditorSession.ActionCategories(),
            PublicMacros(),
            HeadlessEditorSession.ValueFunctions,
            HeadlessEditorSession.VariableTypes,
            HeadlessEditorSession.ConditionCompares,
            HeadlessEditorSession.TriggerKindOptions,
            HeadlessEditorSession.SystemValueChoices);

    /// <summary>
    /// The project's own shelf, and the machine's public library when a store was handed in. A
    /// broken machine library must not hide the project's shelf, so its failure is swallowed.
    /// </summary>
    private IReadOnlyList<EditorPublicMacroSnapshot> PublicMacros()
    {
        var snapshots = new List<EditorPublicMacroSnapshot>();
        snapshots.AddRange(workspace.Library.Select(entry => Snapshot(entry, "project")));
        if (_publicLibrary is not null)
        {
            try
            {
                snapshots.AddRange(_publicLibrary.Load().Select(entry => Snapshot(entry, "local")));
            }
            catch (Exception)
            {
                // A broken machine library must not hide the project's own shelf.
            }
        }

        return snapshots;
    }

    private static EditorPublicMacroSnapshot Snapshot(PublicMacroEntry entry, string source)
        => new(entry.Id, entry.Version, entry.Macro.Name, entry.Macro.Description, source);
}
