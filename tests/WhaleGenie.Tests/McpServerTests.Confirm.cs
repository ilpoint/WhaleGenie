using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using WhaleGenie.Mcp;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

// The one MCP call the person decides on: a draft goes into the project only after they say so.
public partial class McpServerTests
{
    [Fact]
    public void A_draft_is_written_only_when_the_person_says_so()
    {
        Ui.RunAsync(async () =>
        {
            var viewModel = new MainViewModel();
            var confirm = new Answered(false);
            await using var loop = McpLoopback.Start(viewModel, confirm);
            await using var client = await loop.ConnectAsync();

            var draft = await Draft(client);
            await Wrote(client, "whalegenie_put_macro", new Dictionary<string, object?>
            {
                ["draftId"] = draft,
                ["macro"] = JsonNode.Parse($$"""{"name":"待确认","graph":{{OneNode}}}"""),
            });

            // Refused: the question carried what would change, and nothing was written.
            var refused = await client.CallToolAsync("whalegenie_apply",
                new Dictionary<string, object?> { ["draftId"] = draft });
            Assert.True(refused.IsError == true);
            Assert.Equal(McpErrors.ApplyNotConfirmed, Code(refused));
            Assert.DoesNotContain(viewModel.Macros, macro => macro.Name == "待确认");
            var asked = Assert.Single(confirm.Asked);
            Assert.Equal(draft, asked.DraftId);
            Assert.Equal(1, asked.Preview.Totals.Added);
            Assert.Equal("待确认", Assert.Single(asked.Preview.Macros).Name);

            // The draft is still the draft: the same call, after the person says yes, writes it.
            confirm.Accept = true;
            var applied = await client.CallToolAsync("whalegenie_apply",
                new Dictionary<string, object?> { ["draftId"] = draft });
            Assert.True(applied.IsError is not true,
                applied.Content.OfType<TextContentBlock>().First().Text);
            Assert.Contains(viewModel.Macros, macro => macro.Name == "待确认");

            await loop.StopAsync();
            return true;
        });
    }

    [Fact]
    public void A_draft_nobody_answers_is_not_applied()
    {
        Ui.RunAsync(async () =>
        {
            var viewModel = new MainViewModel();
            var confirm = new Answered(false) { Silent = true };
            await using var loop = McpLoopback.Start(viewModel, confirm);
            await using var client = await loop.ConnectAsync();

            var draft = await Draft(client);
            await Wrote(client, "whalegenie_put_macro", new Dictionary<string, object?>
            {
                ["draftId"] = draft,
                ["macro"] = JsonNode.Parse($$"""{"name":"没人管","graph":{{OneNode}}}"""),
            });

            // A question left alone is an answer in itself: the wait ends and the draft stays out.
            var wait = McpTools.ApplyWait;
            McpTools.ApplyWait = TimeSpan.FromMilliseconds(50);
            try
            {
                var refused = await client.CallToolAsync("whalegenie_apply",
                    new Dictionary<string, object?> { ["draftId"] = draft });
                Assert.True(refused.IsError == true);
                Assert.Equal(McpErrors.ApplyNotConfirmed, Code(refused));
            }
            finally
            {
                McpTools.ApplyWait = wait;
            }

            Assert.DoesNotContain(viewModel.Macros, macro => macro.Name == "没人管");

            await loop.StopAsync();
            return true;
        });
    }

    /// <summary>The person at the window, scripted: yes, no, or nobody there at all.</summary>
    private sealed class Answered(bool accept) : IMcpApplyConfirm
    {
        public List<McpApplyRequest> Asked { get; } = [];

        public bool Accept { get; set; } = accept;

        public bool Silent { get; init; }

        public Task<bool> AskAsync(McpApplyRequest request, CancellationToken token = default)
        {
            Asked.Add(request);
            return Silent
                ? Task.Delay(Timeout.InfiniteTimeSpan, token)
                    .ContinueWith(_ => false, TaskContinuationOptions.ExecuteSynchronously)
                : Task.FromResult(Accept);
        }
    }
}
