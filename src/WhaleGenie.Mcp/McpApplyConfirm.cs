using System.Threading;
using System.Threading.Tasks;

namespace WhaleGenie.Mcp;

/// <summary>What a person is asked before a draft is written into the open project.</summary>
public sealed record McpApplyRequest(
    string Id,
    string DraftId,
    McpPreviewResult Preview,
    int Blocking,
    bool Forced);

/// <summary>
/// The question a draft has to get past before it is written into the open project. A client that
/// asks to apply is asking the person, so the answer is theirs: nothing is written until it is yes.
/// </summary>
public interface IMcpApplyConfirm
{
    Task<bool> AskAsync(McpApplyRequest request, CancellationToken token = default);
}

/// <summary>
/// No person to ask — the program's own self-check — so the draft goes in. The windowed app
/// registers a host that puts the question to the page instead.
/// </summary>
public sealed class McpApplyAllowed : IMcpApplyConfirm
{
    public Task<bool> AskAsync(McpApplyRequest request, CancellationToken token = default)
        => Task.FromResult(true);
}
