using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>
/// One frozen look handed to the web picker. The picture and its marks travel as one view; the
/// page edits the offset or the colour rows and answers through the two bridge methods.
/// </summary>
[BridgeContract]
public sealed record LookPickRequest(
    int RequestId,
    string Mode,
    LookView View,
    IReadOnlyList<string> Entries,
    IReadOnlyList<string> Variables);
