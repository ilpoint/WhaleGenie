using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.RunValues;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Runtime;

/// <summary>
/// One debugger session as the run panel drives it: the run model, the clock that keeps the panel
/// following it, and the frames a run looked at. The bridge above parses what the page asked for and
/// forwards it here, so the session itself can be read without a page attached.
/// </summary>
internal sealed class RunSession(ProjectWorkspace workspace, TriggerRuntime runtime, IUiPost? ui = null)
    : IDisposable
{
    private readonly IUiPost _ui = ui ?? InlineUiPost.Instance;
    private readonly LookHistory _looks = new();
    private readonly MacroGraphExecutor _graphs = new();
    private readonly MacroGraphRunner _graphRuns = new();
    private RunViewModel? _run;
    private BreakpointValueSession? _breakpointValue;
    private Timer? _timer;

    /// <summary>The run model this session drives, or null before a macro is loaded and after unload.</summary>
    public RunViewModel? Run => _run;

    /// <summary>The frame the panel is showing, as the page draws it, or null while it shows none.</summary>
    public RunLook? Look => _looks.Active;

    /// <summary>Every frame the session kept, newest last, which is what the page's history lists.</summary>
    public IReadOnlyList<RunLook> Looks => _looks.Frames;

    /// <summary>True when the person picked an older frame and the run is not to take it back.</summary>
    public bool LookPinned => _looks.Pinned;

    /// <summary>The frame a step asked to open, raised on the interface thread once it is encoded.</summary>
    public event Action<RunLook>? LookChanged;

    /// <summary>One tick of the clock a live run keeps, raised on the interface thread.</summary>
    public event Action? Ticked;

    /// <summary>The run has settled and its final state is ready to be pushed.</summary>
    public event Action? Finished;

    /// <summary>True once a macro has been loaded, until the page leaves the panel.</summary>
    public bool IsLoaded => _run is not null;

    /// <summary>Points the session at a macro without running it; the bridge says how to start it.</summary>
    public async Task LoadAsync(MacroItem macro)
    {
        // A graph that cannot execute is refused before it reaches the run panel. A tree macro has
        // no graph nodes yet, so only a graph document is checked here.
        if (macro.Graph.Nodes.Count > 0 || macro.Graph.Edges.Count > 0
            || macro.Graph.Entry.Length > 0)
        {
            var problems = GraphValidator.Validate(macro.Graph);
            if (problems.Count > 0)
            {
                throw new InvalidOperationException(Strings.Format("Run.GraphInvalid",
                    problems[0].Code, problems[0].Detail));
            }
        }

        if (_run is null)
        {
            _run = NewRun();
        }

        RunViewModel run = _run;
        await run.DebugAsync(macro);

        // What the armed triggers are waiting for is read once when the macro is loaded and again on
        // every tick: a macro that was expected to run and did not is answered by that list, and a
        // list read once at load time would be about a moment that has passed.
        run.RefreshTriggers();
    }

    /// <summary>
    /// Runs a graph document through the engine's scheduler. The debugger keeps driving the tree
    /// path; this is the graph path a caller takes when the macro it holds carries a graph, and it
    /// refuses a graph the validator rejects rather than letting it start.
    /// </summary>
    public Task<GraphRunResult> RunGraphAsync(MacroItem macro, GraphNodeRunner runner,
        CancellationToken cancellationToken = default)
        => _graphs.RunAsync(macro.Graph, runner, cancellationToken);

    /// <summary>
    /// The production graph run: the same guard as above, carried out by the tree runner the
    /// application already has. A caller holding a macro with a graph takes this road, so the
    /// engine's scheduler decides the order rather than the file's node list.
    /// </summary>
    public Task<GraphRunOutcome> RunGraphAsync(MacroItem macro, MacroRunner runner,
        CancellationToken cancellationToken = default)
        => _graphRuns.RunAsync(macro.Graph, runner, cancellationToken);

    /// <summary>
    /// Carries out one of the panel's words — run, step, stop, continue or skip — and says whether it
    /// was one of them. Refusing in the page's own error codes belongs to the bridge, so an unknown
    /// word is a plain false here rather than an exception.
    /// </summary>
    public Task<bool> CommandAsync(string command)
    {
        if (_run is null)
        {
            return Task.FromResult(false);
        }

        switch (command)
        {
            case "run":
                _run.RunCommand.Execute(null);
                break;
            case "step":
                _run.StepCommand.Execute(null);
                break;
            case "stop":
                _run.StopCommand.Execute(null);
                break;
            case "continue":
                _run.ContinueCommand.Execute(null);
                break;
            case "skip":
                _run.SkipStepCommand.Execute(null);
                break;
            default:
                return Task.FromResult(false);
        }

        return Task.FromResult(true);
    }

    /// <summary>
    /// Shows a frame the session already kept, which is what picking one out of the history asks
    /// for. Nothing is run and nothing is read again: the picture is one the run had already taken,
    /// and what changes is which of them the panel draws.
    /// </summary>
    public bool SelectLook(string stepId) => _looks.Select(stepId);

    /// <summary>Lets go of the picked frame and shows the newest one the run kept.</summary>
    public bool ShowLatestLook() => _looks.ShowLatest();

    /// <summary>
    /// The full-resolution pixels of one kept frame, or null when the run has already let that
    /// frame go. The thumbnail the panel was given is deliberately small; this is asked for only
    /// when the viewer opens, so a run that loops does not put a screenful on the pipe every time.
    /// </summary>
    public async Task<RunLookImage?> LookImageAsync(string stepId)
    {
        if (!_looks.Frames.Any(kept => string.Equals(kept.StepId, stepId, StringComparison.Ordinal))
            || _run?.LookOf(stepId) is not { } look || look.Frame.IsEmpty)
        {
            return null;
        }

        return await Task.Run(() =>
        {
            var image = Png(look.Frame);
            var needle = look.Needle is { IsEmpty: false } picture ? Png(picture) : null;
            return new RunLookImage(stepId, image, needle,
                LookViewProjection.MetadataFor(look, look.Frame.Width, look.Frame.Height,
                    look.Origin.X, look.Origin.Y));
        });
    }

    private static string Png(ImageFrame frame)
        => "data:image/png;base64," + Convert.ToBase64String(PngWriter.Encode(frame));

    /// <summary>
    /// Opens the shared value picker on a breakpoint condition. A condition belongs to the run, not
    /// to a step parameter, so it gets its own small value session instead of borrowing the editor's
    /// action form; the picker still receives the same names and functions the viewer offers. The
    /// session lives in <see cref="BreakpointValueSession"/> so this runtime class does not name the
    /// editing layer's value types.
    /// </summary>
    public EditorValueSnapshot OpenBreakpointValue(string stepId)
    {
        var run = _run ?? throw new InvalidOperationException(Strings.Get("Run.NotLoaded"));
        var row = run.Steps.FirstOrDefault(step => string.Equals(step.Id, stepId, StringComparison.Ordinal))
            ?? throw new InvalidOperationException(Strings.Get("Run.UnknownStep"));
        _breakpointValue = new BreakpointValueSession(run, row);
        return _breakpointValue.Open();
    }

    /// <summary>One key from the breakpoint's value picker, translated into its headless command.</summary>
    public EditorValueSnapshot BreakpointValueCommand(EditorValueKeyCommand command)
        => RequiredBreakpointValue().Execute(command);

    public EditorValueOutcome ConfirmBreakpointValue()
    {
        var outcome = RequiredBreakpointValue().Confirm();
        if (outcome.Closed)
        {
            _breakpointValue = null;
        }

        return outcome;
    }

    public EditorValueOutcome CancelBreakpointValue()
    {
        var session = RequiredBreakpointValue();
        _breakpointValue = null;
        return session.Cancel();
    }

    private BreakpointValueSession RequiredBreakpointValue()
        => _breakpointValue ?? throw new InvalidOperationException(Strings.Get("Run.NotLoaded"));

    /// <summary>Leaving the panel ends the debugger session: stop the clock and release the run.</summary>
    public void Unload()
    {
        StopClock();
        if (_run?.IsBusy == true)
        {
            _run.StopCommand.Execute(null);
        }

        _run = null;
        _breakpointValue = null;
        _looks.Clear();
    }

    /// <summary>The full state for a query or command reply; an unloaded session reads as the empty panel.</summary>
    public RunState Snapshot()
        => RunStateProjection.Project(_run, _looks.Active, _looks.Frames, _looks.Pinned);

    /// <summary>Starts the clock that makes the panel follow a live run; a second call keeps the same clock.</summary>
    public void StartClock()
    {
        if (_timer is not null)
        {
            return;
        }

        _timer = new Timer(_ => _ui.Post(() =>
        {
            _run?.RefreshTriggers();
            Ticked?.Invoke();
        }), null, TimeSpan.FromMilliseconds(250), TimeSpan.FromMilliseconds(250));
    }

    /// <summary>Stops the clock until something starts it again.</summary>
    public void StopClock()
    {
        _timer?.Change(Timeout.Infinite, Timeout.Infinite);
        _timer?.Dispose();
        _timer = null;
    }

    /// <summary>
    /// Ends the session for good. The frames go with it: a picture is the largest thing a session
    /// holds, and a deleted session has nobody left to show it to.
    /// </summary>
    public void Dispose()
    {
        _timer?.Dispose();
        _timer = null;
        _breakpointValue = null;
        _looks.Clear();
    }

    private RunViewModel NewRun()
    {
        var run = new RunViewModel([], runtime.Devices, listed: [.. workspace.Macros],
            triggers: runtime.Triggers, variables: workspace.Variables, ui: _ui);
        run.LookTaken += look =>
        {
            var encoded = FrameDataUrl.Encode(look.Frame);
            var view = LookViewProjection.Create(look, encoded.Image,
                look.Frame.Width, look.Frame.Height, encoded.Width, encoded.Height,
                look.Origin.X, look.Origin.Y);
            var built = new RunLook(look.StepId, look.StepType, look.Looking, view, view.Metadata);
            _looks.Keep(built);
            LookChanged?.Invoke(built);
        };
        run.StepRan += step =>
        {
            if (string.Equals(step.Outcome, "failed", StringComparison.Ordinal))
            {
                _looks.Unpin();
                if (_looks.Active is { } active)
                {
                    LookChanged?.Invoke(active);
                }
            }
        };
        run.Finished += () => Finished?.Invoke();
        return run;
    }
}

/// <summary>
/// The frames one session kept, newest last, and the one the panel is showing. A run that loops over
/// a search makes a picture every time round, so only the newest few are held; a step that looks
/// again replaces its own earlier picture rather than adding a second one, because the thumbnail
/// stands for that step rather than for one try at it.
/// </summary>
internal sealed class LookHistory
{
    /// <summary>
    /// How many frames the session keeps. The page grows its own list by the same amount while a
    /// run adds pictures between two replies, so the two lists agree until the next full state.
    /// </summary>
    public const int Kept = 20;

    private readonly List<RunLook> _looks = [];
    private string _pinned = string.Empty;
    private RunLook? _active;

    /// <summary>The frames still held, newest last.</summary>
    public IReadOnlyList<RunLook> Frames => _looks;

    /// <summary>The frame the panel is showing, or null while it shows none.</summary>
    public RunLook? Active => _active;

    /// <summary>True when a frame was picked by hand and the run is not to replace it.</summary>
    public bool Pinned => _pinned.Length > 0;

    /// <summary>Puts a frame the run just took on the list and shows it unless one is pinned.</summary>
    public void Keep(RunLook look)
    {
        _looks.RemoveAll(kept => string.Equals(kept.StepId, look.StepId, StringComparison.Ordinal));
        _looks.Add(look);
        if (_looks.Count > Kept)
        {
            _looks.RemoveRange(0, _looks.Count - Kept);
        }

        // A pinned step keeps following its own new frames: the pin says which step is worth
        // watching, not which try at it.
        if (_pinned.Length == 0 || string.Equals(_pinned, look.StepId, StringComparison.Ordinal))
        {
            _active = look;
        }
    }

    /// <summary>Shows a frame already kept and holds the run to it; false when the step left none.</summary>
    public bool Select(string stepId)
    {
        var kept = _looks.FirstOrDefault(look => string.Equals(look.StepId, stepId, StringComparison.Ordinal));
        if (kept is null)
        {
            return false;
        }

        _active = kept;
        _pinned = stepId;
        return true;
    }

    /// <summary>Shows the newest kept frame again and lets the run follow itself.</summary>
    public bool ShowLatest()
    {
        if (_looks.Count == 0)
        {
            return false;
        }

        _active = _looks[^1];
        _pinned = string.Empty;
        return true;
    }

    /// <summary>Lets the run take the panel back, which a failing step is worth doing for.</summary>
    public void Unpin()
    {
        _pinned = string.Empty;
        if (_looks.Count > 0)
        {
            _active = _looks[^1];
        }
    }

    /// <summary>Lets go of every frame, which the session does when it ends.</summary>
    public void Clear()
    {
        _looks.Clear();
        _active = null;
        _pinned = string.Empty;
    }
}
