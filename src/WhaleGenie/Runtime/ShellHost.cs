using System;
using System.Threading.Tasks;
using Avalonia.Controls;
using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>
/// The session a window carries while the web page is the front end: the trigger host with its
/// menu, wheel and panels, the project session with its recovery draft and closing question, and
/// the native windows the pages have not taken over yet. The main window and the web shell build
/// the same pieces; this is the shell's copy, with no hidden main window behind it.
/// </summary>
internal sealed class ShellHost : IDisposable
{
    private readonly ShellNativeWindows _actions;
    private readonly Window _owner;
    private readonly NativeSurfaceHost _surface;
    private readonly TriggerHost _trigger;
    private readonly ProjectSession _session;

    internal ShellHost(ProjectWorkspace workspace, SystemState system, TriggerRuntime runtime,
        RunQuestionHost questions, ShellNativeWindows actions, Window owner, ITriggerFocusProbe focus,
        IMenuOverlay menuOverlay, IWheelOverlay wheelOverlay,
        Func<string, IPanelOverlay> panelFactory, PanelSurface panelFrames,
        WhaleGenie.Projects.IProjectSaver saver, WhaleGenie.Editor.IEditorDocuments editor,
        WhaleGenie.Editor.IEditorLeavePrompt editorPrompt, IUserPrompt prompts)
    {
        _actions = actions;
        _owner = owner;

        _session = new ProjectSession(workspace, actions.SaveAsync,
            contents => actions.Restore(contents), editor, saver, editorPrompt);
        _session.UseWebPrompts(prompts);
        _session.Watch();

        _surface = new NativeSurfaceHost(workspace, runtime, system, runtime.Devices,
            () => owner, () => _trigger!.Plan, actions, menuOverlay, wheelOverlay, panelFactory,
            panelFrames);
        _trigger = new TriggerHost(workspace, system, runtime, runtime.Devices, _surface,
            questions, focus);
        _actions.Host = _trigger;
        _trigger.Attach();
        _surface.RefreshForSystemToggle();
    }

    internal ShellNativeWindows Actions => _actions;

    /// <summary>Opens the menu the way the launcher does; the debug switch uses it to check the host.</summary>
    internal void OpenMenu() => _surface.OpenMenu();

    internal ProjectSession Session => _session;

    internal AppTray? Tray
    {
        get => _session.Tray;
        set => _session.Tray = value;
    }

    internal Task OfferRecoveryAsync() => _session.OfferRecoveryAsync();

    internal void OnClosing(WindowClosingEventArgs e) => _session.OnClosing(e, _owner);

    public void Dispose()
    {
        _trigger.Dispose();
        _surface.Dispose();
        _session.Stop();
        _actions.Dispose();
    }
}
