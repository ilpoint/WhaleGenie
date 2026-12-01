using System;
using System.Globalization;


namespace WhaleGenie.Core.Devices;

// What a search found: one match, the order they are offered in, and the query that asked.
/// <summary>Where a reference image was found, and how well it matched.</summary>
public sealed record ImageMatch(double Score, ScreenPoint Location, ScreenSize Size)
{
    /// <summary>The middle of the match, which is what a click aims at.</summary>
    public ScreenPoint Center => new(Location.X + (Size.Width / 2), Location.Y + (Size.Height / 2));
}

/// <summary>
/// How a reference picture is looked for. The three ways of comparing two pictures pixel for pixel
/// and the one way of pairing up their features are one list rather than two settings, because
/// they answer one question — and because a step that pairs up features has no use for which way
/// pixels are compared, so offering both would leave one of them doing nothing.
/// </summary>
public enum MatchAlgorithm
{
    /// <summary>
    /// Normalised correlation: the area may come out brighter or darker overall and it still
    /// matches, which is what a macro usually wants.
    /// </summary>
    Normed,

    /// <summary>
    /// Normalised cross correlation, which does not take the brightness out first: steadier for a
    /// very small reference picture, where there is little to average.
    /// </summary>
    Correlated,

    /// <summary>
    /// Normalised square difference read the other way round: what it wants is a pixel for pixel
    /// copy. A flat coloured icon or a screenshot of a dialog is the case for it.
    /// </summary>
    Difference,

    /// <summary>
    /// Pairing up the features found in both pictures: slower, and it still finds the thing when
    /// it is drawn at another size or has something small changed about it.
    /// </summary>
    Feature,
}

/// <summary>
/// What order the hits are counted in, which is what "the third one" means. Which of these a step
/// is offered is the catalogue's answer rather than this list's: a pixel hit has no size to weigh,
/// and writing read off the screen is counted the way the model read it.
/// </summary>
public enum MatchOrder
{
    /// <summary>Across each line from the left, lines from the top, the order a person counts them in.</summary>
    Reading,

    /// <summary>The same reading, from the right of the area to the left.</summary>
    ReadingBack,

    /// <summary>
    /// The same reading, from the bottom of the area upwards. A list of things stacked against the
    /// bottom of a window is counted upwards, and the last one drawn is the one nearest the edge.
    /// </summary>
    ReadingUp,

    /// <summary>From the bottom right corner of the area to the top left, the way round that is left.</summary>
    ReadingBackUp,

    /// <summary>
    /// A weighted score of how alike a hit is and how big its box is, which is one answer rather
    /// than "the surest" and "the biggest" pulling against each other. A picture search weighs in
    /// only its likeness: every box it finds is the reference picture's own size.
    /// </summary>
    Combined,

    /// <summary>
    /// The one nearest a point on the screen — the step's own specified point, or the middle of
    /// what it searched. The point is re-read on every look, so it can follow whatever the macro
    /// wrote there.
    /// </summary>
    Near,

    /// <summary>The surest first, wherever on the screen it is. Kept for the hit kinds that have no box to weigh.</summary>
    Score,

    /// <summary>
    /// The biggest box first. A reading of writing can be a whole line or one word, so the biggest
    /// one is how a step says "the whole banner, not a piece of it".
    /// </summary>
    Area,

    /// <summary>
    /// Shuffled, for a macro that must not always take the same one of several.
    /// </summary>
    Random,
}

/// <summary>
/// How a search walks the places it considers, which is what decides which hits come back at all:
/// a step that wants the third one in reading order cannot be answered by a search that hands over
/// the three surest and leaves the re-ordering to the caller. The four directions and a point are
/// walked by the device itself; everything else is the search's own order — surest first — which
/// the caller then sorts.
/// </summary>
public enum SearchWalk
{
    /// <summary>The search's own order: the surest places first, wherever they are.</summary>
    Score,

    /// <summary>Across each line from the left, lines from the top.</summary>
    Reading,

    /// <summary>Across each line from the right, lines from the top.</summary>
    ReadingBack,

    /// <summary>Across each line from the left, lines from the bottom.</summary>
    ReadingUp,

    /// <summary>Across each line from the right, lines from the bottom.</summary>
    ReadingBackUp,

    /// <summary>However far from <see cref="VisionQuery.Near"/> each place is, nearest first.</summary>
    Near,
}

/// <summary>
/// One colour a reference picture is found regardless of, and how far a pixel may sit from it and
/// still count as it: 0 asks for the very same colour.
/// </summary>
public readonly record struct TransparentColour(PixelColor Colour, double TolerancePercent);

/// <summary>
/// One search asked for: how it is done, how sure it has to be, what to leave out, and which way
/// round the places are walked.
/// </summary>
/// <remarks>
/// <see cref="Limit"/> counts the answers in the walk's own order rather than the surest ones:
/// asking for three of them down the screen is three, not the three best sorted afterwards.
/// <see cref="Transparent"/> is every colour the reference picture has to be found regardless of,
/// each with how far a pixel may sit from it; a pixel that near any of them takes no part in the
/// comparing. One picture may need several, and one of them may have been taken with more slack
/// than another, so the tolerance belongs to the colour rather than to the search.
/// </remarks>
public sealed record VisionQuery(
    MatchAlgorithm Algorithm = MatchAlgorithm.Normed,
    double ConfidencePercent = 90,
    int MinFeatures = 6,
    IReadOnlyList<TransparentColour>? Transparent = null,
    int Limit = 1,
    SearchWalk Walk = SearchWalk.Score,
    ScreenPoint Near = default);

/// <summary>
/// One run of a detection model over a region: how sure a guess has to be, how many pixels of the
/// region are handed to it, how much two guesses may overlap and still be kept, which classes are
/// wanted, where the names of those classes are written, and how many guesses are collected at
/// most. Which model it is is said by the path of the file, which travels beside this.
/// </summary>
/// <remarks>
/// The overlap is what stops one thing being reported five times: a model answers with a guess per
/// place it thinks the thing is, and two guesses over the same thing are one find rather than two.
/// It is told apart by class, because two different things drawn one over the other are both there.
///
/// The classes are written the way the user wrote them — a name from the model's embedded names
/// or from the label file, or a number — because a name has to be turned into the number the model
/// answers with.
/// </remarks>
public sealed record DetectionQuery(
    double ConfidencePercent = 25,
    int InputSize = 640,
    double IouPercent = 45,
    IReadOnlyList<string>? Labels = null,
    int Limit = 1,
    string LabelFile = "");

/// <summary>
/// One thing a detection model found: where it is on the screen, how sure the model was, and which
/// class of thing it is — both the number the model answers with and the name the model's embedded
/// names or the user's label file gives that number, which is empty when neither names it.
/// </summary>
public sealed record DetectionHit(
    double Score,
    ScreenPoint Location,
    ScreenSize Size,
    int ClassId,
    string Label);

/// <summary>
/// One piece of text found on screen. The confidence is the reading model's own score rather than
/// a percentage: it is the average, over the characters it read, of how far ahead the model's best
/// guess was, so a bigger number means a surer reading but there is no range it has to sit in.
/// </summary>
public sealed record TextSpan(string Text, ScreenPoint Location, ScreenSize Size, double Confidence)
{
    public ScreenPoint Center => new(Location.X + (Size.Width / 2), Location.Y + (Size.Height / 2));
}
