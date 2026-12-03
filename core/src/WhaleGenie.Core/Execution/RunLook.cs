using System.Collections.Generic;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Core.Execution;

/// <summary>What sort of looking a step did, which decides how its numbers read.</summary>
public enum LookKind
{
    /// <summary>A reference picture was looked for. Scores are confidences, from zero to one.</summary>
    Template,

    /// <summary>A colour was looked for. Scores say how close each pixel came, one being exact.</summary>
    Colour,

    /// <summary>Writing was read. The score is the reading model's own and has no fixed range.</summary>
    Text,

    /// <summary>
    /// Things were looked for with a detection model. Scores are confidences, from zero to one, and
    /// each mark is the kind of thing the model says it found.
    /// </summary>
    Detection,

    /// <summary>A picture was taken of part of the screen. There is nothing to score.</summary>
    Capture,

    /// <summary>
    /// The clipboard was holding a picture, and the step took it. Nothing was looked at on the
    /// screen and nothing was compared, so there is no score and no mark.
    /// </summary>
    Clipboard,

    /// <summary>One pixel was watched, with a square of screen around it to look at.</summary>
    Pixel,
}

/// <summary>What one mark on the picture stands for.</summary>
public enum LookRole
{
    /// <summary>Where the step looked: a search area, or the rectangle a capture covered.</summary>
    Area,

    /// <summary>Somewhere the thing was found, but not the one the step went with.</summary>
    Candidate,

    /// <summary>The one the step went with.</summary>
    Hit,

    /// <summary>Where the step acted, or is about to act — the point a click is aimed at.</summary>
    Target,
}

/// <summary>One mark drawn on the picture a step looked at.</summary>
/// <remarks>
/// The geometry and the score are the ones the engine worked with, already in screen pixels. A
/// mark that stands for a search area carries no score: nothing was compared there.
/// </remarks>
public sealed record LookBox(ImageMatch Match, LookRole Role, string? Label = null);

/// <summary>
/// What one step saw when it looked at the screen: the picture itself, where that picture sits on
/// the screen, and every mark on it.
/// </summary>
/// <remarks>
/// The engine hands this over as it stands rather than drawing anything — the interface owns the
/// drawing, and a run nobody is watching pays nothing for it. A step that looked more than once,
/// such as one that waited, hands over the last look: that is the one worth seeing when a step did
/// not find what it wanted.
/// </remarks>
public sealed record StepLook
{
    /// <summary>The step that looked, named the way breakpoints and step results name it.</summary>
    public required string StepId { get; init; }

    public required string StepType { get; init; }

    public required LookKind Kind { get; init; }

    /// <summary>The picture that was looked at, in the layout the rest of the engine uses.</summary>
    public required ImageFrame Frame { get; init; }

    /// <summary>Where the top left corner of <see cref="Frame"/> sits on the screen.</summary>
    public required ScreenPoint Origin { get; init; }

    public IReadOnlyList<LookBox> Boxes { get; init; } = [];

    /// <summary>
    /// Which mark is the one the step went with, counted from one inside <see cref="Boxes"/>, or
    /// zero when the step went with none of them.
    /// </summary>
    public int ChosenIndex { get; init; }

    /// <summary>What the step was after, as the user wrote it: a picture, a colour, some writing.</summary>
    public string Looking { get; init; } = string.Empty;

    /// <summary>
    /// The score a hit had to reach to count, in the same units as the marks carry, or null when
    /// the step was not asking for a score at all. It is what turns "the best was 0.62" into "the
    /// best was 0.62 and it needed 0.9".
    /// </summary>
    public double? Minimum { get; init; }

    /// <summary>The reference picture itself, for the steps that looked for one.</summary>
    public ImageFrame? Needle { get; init; }

    /// <summary>
    /// Which of the pictures the step looked for this is, counted from one, together with how many
    /// it listed. Zero for both when the step was not looking for a picture at all, and 1 of 1 for
    /// the steps that hold a single one. What it answers is "which of the three was it".
    /// </summary>
    public int PictureNumber { get; init; }

    public int PictureCount { get; init; }

    /// <summary>Anything else about this look worth saying, such as the writing that was read.</summary>
    public string? Note { get; init; }

    /// <summary>
    /// The window the picture was read out of, or empty when it came from the desktop. A step that
    /// looked at the wrong window — or at a window that is not there any more — is answered by
    /// seeing which window it was really reading.
    /// </summary>
    public string Source { get; init; } = string.Empty;

    /// <summary>Which way the picture was taken, once "automatic" has been answered.</summary>
    public CaptureWay Method { get; init; } = CaptureWay.Auto;

    /// <summary>
    /// The numbers the capture itself reported: the rectangle asked for, the window's rectangles,
    /// the content size, the row pitch and the way it was read. Empty when the picture did not come
    /// from a capture this run made.
    /// </summary>
    public CaptureDiagnostics? Capture { get; init; }
}

/// <summary>Where steps hand over what they saw, for a debugger to draw.</summary>
/// <remarks>
/// Kept apart from <see cref="IRunHost"/> on purpose: a macro a trigger started has nobody
/// watching it, and building a picture for every step of it would only cost time. A runner that
/// is given no looks therefore builds none.
/// </remarks>
public interface IRunLooks
{
    void Look(StepLook look);

    /// <summary>
    /// What the step that has just finished came to: how long it took, how it ended, why if it
    /// failed, and everything it worked out. Said for every step that ran, not only the ones that
    /// looked at the screen — the question it answers is "what did this step do and what could it
    /// have handed over", which no log line and no outcome variable says on its own.
    /// </summary>
    void Ran(StepRun run);

    /// <summary>
    /// Which window the step about to look is reading, as it stands for this look, or null when it is
    /// reading the desktop. Said before every picture is taken rather than with the look itself,
    /// because "which window is this reading" is a different answer from "what did it find there": a
    /// frame around the window being read is what says whether the window the step names is the window
    /// it means. The window comes along rather than its handle alone because a frame belongs where the
    /// window is now, and a window that is being moved while it is watched is the case that makes that
    /// worth saying on every look.
    /// </summary>
    void Reading(WindowInfo? window);
}

/// <summary>
/// What came of looking once: the look itself, or the message key and its detail saying why the
/// looking could not be done at all. The key travels as a key the way every other run failure
/// does, because the engine has no language.
/// </summary>
public sealed record LookOutcome(StepLook? Look, string Key = "", string Detail = "");

/// <summary>
/// What came of asking one condition on its own rather than as part of a step: the answer, or the
/// message key and its detail saying why it could not be answered at all. The key travels as a key
/// the way every other run failure does, because the engine has no language.
/// </summary>
public sealed record ConditionOutcome(bool Holds, string Key = "", string Detail = "");
