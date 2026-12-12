using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;

namespace WhaleGenie.Mcp;

// Node-level editing through patches: what changes, what is refused and what the result says.
internal sealed partial class McpSelfCheck
{
    private async Task PatchAsync(CancellationToken token)
    {
        var opened = await InvokeAsync("whalegenie_open_project", [], token).ConfigureAwait(false);
        var draft = Field(opened.Text, "draftId");
        if (string.IsNullOrWhiteSpace(draft))
        {
            Add("patch.open", McpCheckResult.Fail, opened.Text);
            return;
        }

        _drafts.Add(draft!);
        var name = _options.ScratchMacro + " (patch)";

        var nodes = new JsonArray();
        var edges = new JsonArray();
        for (var at = 0; at < 40; at++)
        {
            var id = $"n{at + 1:00}";
            nodes.Add(new JsonObject
            {
                ["id"] = id,
                ["type"] = "control.delay",
                ["x"] = 80 + (at * 220),
                ["y"] = 80,
                ["params"] = new JsonObject { ["ms"] = "10" },
            });
            if (at > 0)
            {
                edges.Add(new JsonObject
                {
                    ["id"] = $"e{at:00}",
                    ["kind"] = "exec",
                    ["from"] = new JsonObject { ["node"] = $"n{at:00}", ["port"] = "exec-out" },
                    ["to"] = new JsonObject { ["node"] = id, ["port"] = "exec-in" },
                });
            }
        }

        var macro = new JsonObject
        {
            ["name"] = name,
            ["graph"] = new JsonObject
            {
                ["entry"] = "n01",
                ["nodes"] = nodes,
                ["edges"] = edges,
            },
        };
        var countedFrom = _report.Calls.Count;
        var put = await InvokeAsync("whalegenie_put_macro", MacroArguments(draft!, macro), token)
            .ConfigureAwait(false);
        var resend = _report.Calls.Skip(countedFrom).Sum(call => call.RequestBytes);
        _report.Metrics["macro.resendBytes"] = resend;
        _report.Metrics["macro.nodes"] = 40;

        var ids = Ids(put.Text);
        _report.Metrics["macro.ids"] = ids.Count;
        Add("patch.put", put.Failed ? McpCheckResult.Fail : McpCheckResult.Pass,
            put.Failed ? put.Text : $"{Field(put.Text, "nodes")} nodes, {ids.Count} ids in the outline");

        // A node is addressed by the id the file keeps, and the outline is where a client learns it.
        // Forty distinct ids is what a macro has to carry before a patch or a condition can name one.
        Add("patch.ids", ids.Count == 40 && ids.Distinct(StringComparer.Ordinal).Count() == 40
                ? McpCheckResult.Pass
                : McpCheckResult.Missing,
            ids.Count == 0
                ? "the write answer carries no node ids"
                : $"{ids.Count} ids, {ids.Distinct(StringComparer.Ordinal).Count()} distinct");

        if (ids.Count == 0)
        {
            Add("patch.set", McpCheckResult.Missing, "there is no node id to patch by");
            Add("patch.value", McpCheckResult.Missing, "there is no node id to read back");
            Add("patch.structure", McpCheckResult.Missing, "there is no node id to work with");
            Add("patch.list", McpCheckResult.Missing, "there is no node id to work with");
            Add("patch.refuse", McpCheckResult.Missing, "there is no node id to work with");
            return;
        }

        var first = ids[0];
        var patchedFrom = _report.Calls.Count;
        var set = await InvokeAsync("whalegenie_patch_macro", new Dictionary<string, object?>(
            StringComparer.Ordinal)
        {
            ["draftId"] = draft,
            ["name"] = name,
            ["operations"] = new JsonArray(new JsonObject
            {
                ["op"] = "setNode",
                ["id"] = first,
                ["params"] = new JsonObject { ["ms"] = "777" },
            }),
        }, token).ConfigureAwait(false);
        var patchBytes = _report.Calls.Skip(patchedFrom).Sum(call => call.RequestBytes);
        _report.Metrics["patch.requestBytes"] = patchBytes;
        _report.Metrics["patch.saving"] = patchBytes == 0 ? 0 : (double)resend / patchBytes;

        Add("patch.set", set.Failed ? McpCheckResult.Fail : McpCheckResult.Pass,
            set.Failed
                ? set.Text
                : $"one parameter for {patchBytes} bytes against {resend} for the whole macro");

        var read = await InvokeAsync("whalegenie_get_macro", new Dictionary<string, object?>(
            StringComparer.Ordinal)
        {
            ["draftId"] = draft,
            ["name"] = name,
        }, token).ConfigureAwait(false);
        var written = ValueAt(read.Text, first, "ms");
        Add("patch.value", written == "777" ? McpCheckResult.Pass : McpCheckResult.Fail,
            written is null ? "the node or its ms field is not in the macro read back" : $"ms is {written}");

        var before = NodeCount(read.Text);
        var inserted = await InvokeAsync("whalegenie_patch_macro", new Dictionary<string, object?>(
            StringComparer.Ordinal)
        {
            ["draftId"] = draft,
            ["name"] = name,
            ["operations"] = new JsonArray(
                new JsonObject
                {
                    ["op"] = "addNode",
                    ["id"] = "extra",
                    ["type"] = "control.delay",
                    ["params"] = new JsonObject { ["ms"] = "5" },
                },
                new JsonObject { ["op"] = "removeNode", ["id"] = first }),
        }, token).ConfigureAwait(false);

        var after = before;
        if (!inserted.Failed)
        {
            var again = await InvokeAsync("whalegenie_get_macro", new Dictionary<string, object?>(
                StringComparer.Ordinal)
            {
                ["draftId"] = draft,
                ["name"] = name,
            }, token).ConfigureAwait(false);
            after = NodeCount(again.Text);
        }

        Add("patch.structure",
            inserted.Failed ? McpCheckResult.Fail
                : after == before ? McpCheckResult.Pass
                : McpCheckResult.Fail,
            inserted.Failed
                ? inserted.Text
                : $"add and remove kept the count at {after} (was {before})");

        // A child graph is as cheap to edit as one value. Without setList, a branch body — the very
        // thing containers were introduced for — would be the one place a client still had to resend
        // the whole macro to change a single node.
        var listFrom = _report.Calls.Count;
        var listed = await InvokeAsync("whalegenie_patch_macro", new Dictionary<string, object?>(
            StringComparer.Ordinal)
        {
            ["draftId"] = draft,
            ["name"] = name,
            ["operations"] = new JsonArray(
                new JsonObject
                {
                    ["op"] = "addNode",
                    ["id"] = "if1",
                    ["type"] = "control.if",
                    ["params"] = new JsonObject
                    {
                        ["condition"] = FormulaJson.Write(Formula.Binary(">",
                            Formula.Name("sys.screenWidth"), Formula.Number(1))),
                    },
                },
                new JsonObject
                {
                    ["op"] = "addEdge",
                    ["from"] = new JsonObject { ["node"] = "n40", ["port"] = "exec-out" },
                    ["to"] = new JsonObject { ["node"] = "if1", ["port"] = "exec-in" },
                },
                new JsonObject
                {
                    ["op"] = "setList",
                    ["node"] = "if1",
                    ["list"] = "then",
                    ["graph"] = new JsonObject
                    {
                        ["entry"] = "t1",
                        ["nodes"] = new JsonArray(new JsonObject
                        {
                            ["id"] = "t1",
                            ["type"] = "control.delay",
                            ["params"] = new JsonObject { ["ms"] = "5" },
                        }),
                        ["edges"] = new JsonArray(),
                    },
                }),
        }, token).ConfigureAwait(false);
        var listBytes = _report.Calls.Skip(listFrom).Sum(call => call.RequestBytes);
        _report.Metrics["patch.listBytes"] = listBytes;

        var reread = listed.Failed
            ? string.Empty
            : (await InvokeAsync("whalegenie_get_macro", new Dictionary<string, object?>(
                StringComparer.Ordinal)
            {
                ["draftId"] = draft,
                ["name"] = name,
            }, token).ConfigureAwait(false)).Text;

        // The child node is read back where a run would find it: inside the then list of its parent.
        var inList = ValueAt(reread, "t1", "ms");
        var listedCount = reread.Length > 0 ? NodeCount(reread) : before;
        var done = !listed.Failed && inList == "5" && listedCount == before + 2;
        Add("patch.list", listed.Failed ? McpCheckResult.Fail
                : done ? McpCheckResult.Pass : McpCheckResult.Missing,
            listed.Failed
                ? listed.Text
                : done
                    ? $"one child graph written for {listBytes} bytes, {listedCount} nodes in all"
                    : "the child graph is not in the macro read back");

        // An edge between ports that cannot make one is the mistake the ports exist to catch. The patch
        // has to refuse it and leave the draft alone, not write it and leave the cleanup to the caller.
        var refused = await InvokeAsync("whalegenie_patch_macro", new Dictionary<string, object?>(
            StringComparer.Ordinal)
        {
            ["draftId"] = draft,
            ["name"] = name,
            ["operations"] = new JsonArray(new JsonObject
            {
                ["op"] = "addEdge",
                ["from"] = new JsonObject { ["node"] = "n02", ["port"] = "exec-out" },
                ["to"] = new JsonObject { ["node"] = "n03", ["port"] = "param:ms" },
            }),
        }, token).ConfigureAwait(false);

        var untouched = refused.Failed;
        if (untouched)
        {
            var last = await InvokeAsync("whalegenie_get_macro", new Dictionary<string, object?>(
                StringComparer.Ordinal)
            {
                ["draftId"] = draft,
                ["name"] = name,
            }, token).ConfigureAwait(false);
            untouched = NodeCount(last.Text) == listedCount;
        }

        Add("patch.refuse", refused.Failed && untouched ? McpCheckResult.Pass : McpCheckResult.Fail,
            !refused.Failed
                ? "an execution edge to a parameter port was written"
                : untouched ? refused.Text : "the refused patch still changed the draft");
    }
}
