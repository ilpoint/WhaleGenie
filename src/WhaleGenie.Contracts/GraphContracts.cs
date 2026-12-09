using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>One action a new macro may use: its key, its name in the current language and its group.</summary>
[BridgeContract]
public sealed record ActionDisplayEntry(string Key, string Name, string Group);

/// <summary>The actions the palette offers, in the order the catalogue lists them.</summary>
[BridgeContract]
public sealed record ActionCatalogue(IReadOnlyList<ActionDisplayEntry> Actions);
