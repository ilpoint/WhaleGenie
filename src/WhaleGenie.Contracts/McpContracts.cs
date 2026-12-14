using System.Collections.Generic;

namespace WhaleGenie.Contracts;

/// <summary>One macro a pending apply would write, as the panel lists it.</summary>
[BridgeContract]
public sealed record McpApplyMacro(string Name, string Change, int Nodes, int NodesBefore);

/// <summary>
/// A draft waiting for the person to say yes: what would be written, in the few figures the panel
/// shows before the whole preview is read.
/// </summary>
[BridgeContract]
public sealed record McpApplyAsk(
    string Id,
    string DraftId,
    bool Forced,
    int Blocking,
    int Added,
    int Changed,
    int Removed,
    IReadOnlyList<McpApplyMacro> Macros);

/// <summary>
/// The two grants a client works under, the configuration block, the audit file, and the apply that
/// is waiting for an answer when there is one.
/// </summary>
[BridgeContract]
public sealed record McpState(
    bool AllowControl,
    bool AllowRun,
    string Config,
    string AuditFile,
    McpApplyAsk? Apply = null);
