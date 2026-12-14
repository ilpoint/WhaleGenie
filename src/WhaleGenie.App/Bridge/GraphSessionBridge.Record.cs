using System;
using System.Globalization;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Recording;
using WhaleGenie.ActionForm;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Bridge;

/// <summary>
/// Recording for the graph page: starting a capture, what it has caught, and the nodes it comes
/// to. Nothing a recording produces is written into the open document — the page merges the nodes
/// as one undo step of its own — so a recording that is stopped is answered with a graph and the
/// document is left exactly as it was. The options are the open workflow's own; a loose graph file
/// has no workflow behind it and records with the defaults a new workflow starts from.
/// </summary>
internal sealed partial class GraphSessionBridge
{
    /// <summary>What a workflow nobody has given options of its own records with.</summary>
    private static readonly MacroItem DefaultChoices = new();

    private readonly object _recordingGate = new();

    /// <summary>The one recording this bridge is running, or null while nothing is being caught.</summary>
    private RecordingSession? _recording;

    /// <summary>Set from the recorder's own thread when the stop shortcut was pressed.</summary>
    private volatile bool _stopRecordingRequested;

    /// <summary>
    /// One recording command: start, state, stop or option. A start while a recording is running
    /// answers the state of the one that is, rather than beginning a second capture over it.
    /// </summary>
    internal Task<object?> Record(JsonElement parameters)
    {
        if (parameters.ValueKind != JsonValueKind.Object)
        {
            throw BadArgument();
        }

        GraphRecordCommand command;
        try
        {
            command = parameters.Deserialize<GraphRecordCommand>(CommandOptions) ?? throw BadArgument();
        }
        catch (JsonException)
        {
            throw BadArgument();
        }

        switch (command.Kind)
        {
            case "start":
                return Task.FromResult<object?>(StartRecording());
            case "state":
                return Task.FromResult<object?>(RecordingState());
            case "stop":
                return Task.FromResult<object?>(StopRecording());
            case "option":
                SetRecordOption(command.Field, command.Value);
                return Task.FromResult<object?>(State());
            default:
                throw BadArgument();
        }
    }

    private object StartRecording()
    {
        lock (_recordingGate)
        {
            if (_recording is { IsRecording: true })
            {
                return State();
            }

            if (devices is null || settings is null)
            {
                throw new BridgeFailureException(BridgeErrors.Internal,
                    Strings.Get("Editor.RecordFailed"));
            }

            var session = new RecordingSession(settings);
            _stopRecordingRequested = false;
            if (!session.Start(devices, WhaleGenieInputGate.IgnoreOwnInput,
                    RecordingChoices().GamepadButtons, () => _stopRecordingRequested = true))
            {
                throw new BridgeFailureException(BridgeErrors.Internal,
                    Strings.Get("Editor.RecordFailed"));
            }

            _recording = session;
            return State();
        }
    }

    /// <summary>
    /// What the page polls while a recording runs. The recorder itself can ask for the recording
    /// to end — its stop shortcut is the only way to stop without the page — so a state asked for
    /// after that is answered with the stop, which is what the person pressing the shortcut meant.
    /// </summary>
    private object RecordingState()
    {
        if (_stopRecordingRequested)
        {
            return StopRecording();
        }

        return State();
    }

    private object StopRecording()
    {
        RecordingSession.Outcome outcome;
        lock (_recordingGate)
        {
            _stopRecordingRequested = false;
            outcome = _recording?.Stop(RecordingChoices()) ?? new RecordingSession.Outcome([], 0);
            _recording = null;
        }

        return new
        {
            captured = outcome.Captured,
            steps = outcome.Steps.Count,
            graph = StepsToGraph.FromSteps(outcome.Steps).ToJson(),
        };
    }

    private GraphRecordState State()
    {
        lock (_recordingGate)
        {
            var session = _recording;
            return new GraphRecordState(session is { IsRecording: true }, session?.Captured ?? 0,
                Options());
        }
    }

    /// <summary>
    /// The recording options of the open workflow the way the editor's record panel reads them,
    /// built straight from the macro the document edits. A loose graph file has no macro, so it
    /// reads the defaults rather than nothing: recording into one is allowed.
    /// </summary>
    private EditorRecordingSnapshot Options()
    {
        var macro = graphs.Macro ?? DefaultChoices;
        return new EditorRecordingSnapshot(
            (int)macro.PositionCapture,
            [Strings.Get("Position.Current"), Strings.Get("Position.Differences")],
            macro.RecordMouseMovement,
            macro.RecordMouseButtons,
            macro.RecordKeyboardKeys,
            macro.RecordGamepadButtons,
            macro.RecordDelays,
            macro.IgnoreDelaysBelowMs,
            macro.DelayScale,
            "×" + macro.DelayScale.ToString("0.##", CultureInfo.InvariantCulture),
            Math.Abs(macro.DelayScale - 1) > 0.001);
    }

    /// <summary>The same options as the translator reads them, for the moment a recording stops.</summary>
    private RecordingOptions RecordingChoices()
    {
        var macro = graphs.Macro ?? DefaultChoices;
        return new RecordingOptions
        {
            MouseMovement = macro.RecordMouseMovement,
            MouseButtons = macro.RecordMouseButtons,
            KeyboardKeys = macro.RecordKeyboardKeys,
            GamepadButtons = macro.RecordGamepadButtons,
            Delays = macro.RecordDelays,
            IgnoreDelaysBelowMs = macro.IgnoreDelaysBelowMs,
            RelativeMovement = macro.PositionCapture is MousePositionMode.SavePositionDifferences,
        };
    }

    /// <summary>
    /// One recording option of the open workflow, written into the macro the document edits and
    /// saved with the graph like every other edit of the page. A loose graph file has no workflow
    /// to hold an option, so it is refused rather than answered as though it had changed.
    /// </summary>
    private void SetRecordOption(string? field, string? value)
    {
        if (graphs.Macro is not { } macro || field is not { Length: > 0 } || value is null)
        {
            throw BadArgument();
        }

        switch (field)
        {
            case "positionCapture":
                var index = int.TryParse(value, out var parsed) ? parsed : 0;
                if (index >= 0 && index <= (int)MousePositionMode.SavePositionDifferences)
                {
                    macro.PositionCapture = (MousePositionMode)index;
                }

                break;
            case "mouseMovement":
                macro.RecordMouseMovement = Yes(value);
                break;
            case "mouseButtons":
                macro.RecordMouseButtons = Yes(value);
                break;
            case "keyboardKeys":
                macro.RecordKeyboardKeys = Yes(value);
                break;
            case "gamepadButtons":
                macro.RecordGamepadButtons = Yes(value);
                break;
            case "delays":
                macro.RecordDelays = Yes(value);
                break;
            case "ignoreDelaysBelowMs":
                macro.IgnoreDelaysBelowMs = decimal.TryParse(value, NumberStyles.Integer,
                    CultureInfo.InvariantCulture, out var milliseconds) ? (int)milliseconds : 0;
                break;
            default:
                throw BadArgument();
        }

        graphs.MarkDirty();
    }
}
