using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>
/// One action a new macro may use: its key, its name and description in the current language, and
/// the grouping the action library draws — the category rail's entry and the section inside it.
/// </summary>
[BridgeContract]
public sealed record ActionDisplayEntry(
    string Key,
    string Name,
    string Group,
    string Description,
    string Category,
    string CategoryLabel,
    string CategoryShort,
    int CategoryRank,
    string GroupLabel,
    int GroupRank);

/// <summary>The actions the palette offers, in the order the catalogue lists them.</summary>
[BridgeContract]
public sealed record ActionCatalogue(IReadOnlyList<ActionDisplayEntry> Actions);
