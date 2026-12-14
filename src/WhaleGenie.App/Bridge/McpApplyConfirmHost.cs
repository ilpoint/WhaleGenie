using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Mcp;

namespace WhaleGenie.Bridge;

/// <summary>
/// The apply question between the MCP tools and the page: a tool asks, the page shows what the
/// preview says, and the person's answer is what the tool gets. One question at a time — a second
/// ask while one is open answers the first with no, because the panel has one card to show.
/// </summary>
public sealed class McpApplyConfirmHost : IMcpApplyConfirm
{
    private readonly object _gate = new();

    private Question? _pending;

    /// <summary>Raised when a question opens or is answered, so the page can be told.</summary>
    public event Action? Changed;

    public McpApplyRequest? Pending
    {
        get
        {
            lock (_gate)
            {
                return _pending?.Request;
            }
        }
    }

    public Task<bool> AskAsync(McpApplyRequest request, CancellationToken token = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var pending = new Question(request);
        lock (_gate)
        {
            _pending?.Complete(false);
            _pending = pending;
        }

        Changed?.Invoke();
        token.Register(() => Answer(request.Id, false));
        return pending.Task;
    }

    /// <summary>The person's answer. A question that is no longer open is not answered twice.</summary>
    public bool Answer(string id, bool accept)
    {
        Question? pending;
        lock (_gate)
        {
            if (_pending is null || _pending.Request.Id != id)
            {
                return false;
            }

            pending = _pending;
            _pending = null;
        }

        pending.Complete(accept);
        Changed?.Invoke();
        return true;
    }

    /// <summary>What the page is shown: the figures and the macro names, in the page's own contract.</summary>
    public McpApplyAsk? Ask()
    {
        if (Pending is not { } request)
        {
            return null;
        }

        var macros = request.Preview.Macros
            .Select(macro => new McpApplyMacro(macro.Name, macro.Change, macro.Nodes, macro.NodesBefore))
            .ToList();
        return new McpApplyAsk(request.Id, request.DraftId, request.Forced, request.Blocking,
            request.Preview.Totals.Added, request.Preview.Totals.Changed, request.Preview.Totals.Removed,
            macros);
    }

    private sealed class Question(McpApplyRequest request)
    {
        private readonly TaskCompletionSource<bool> _answer =
            new(TaskCreationOptions.RunContinuationsAsynchronously);

        public McpApplyRequest Request { get; } = request;

        public Task<bool> Task => _answer.Task;

        public void Complete(bool accept) => _answer.TrySetResult(accept);
    }
}
