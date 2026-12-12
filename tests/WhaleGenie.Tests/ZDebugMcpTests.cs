using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

/// <summary>
/// The draft a client opens has to carry the graph the project holds: the tools read and patch
/// nodes, and a macro whose graph went missing on the way in would be reported as a graph with no
/// entry rather than as the macro the person has open.
/// </summary>
public class McpDraftSnapshotTests
{
    [Fact]
    public void A_project_macro_keeps_its_graph_in_the_draft_a_client_opens()
    {
        Ui.RunAsync(async () =>
        {
            var viewModel = new MainViewModel();
            var macro = new MacroItem { Name = "原宏" };
            macro.Graph.Entry = "d1";
            macro.Graph.Nodes.Add(new GraphNode
            {
                Id = "d1",
                Type = "control.delay",
                Parameters = new JsonObject { ["ms"] = "1" },
            });
            viewModel.AddMacro(macro);

            await using var loop = McpLoopback.Start(viewModel);
            await using var client = await loop.ConnectAsync();

            var opened = await Call(client, "whalegenie_open_project", []);
            var draft = JsonDocument.Parse(opened).RootElement.GetProperty("draftId").GetString()!;
            var validated = await Call(client, "whalegenie_validate",
                new Dictionary<string, object?> { ["draftId"] = draft });
            var listed = await Call(client, "whalegenie_list_macros",
                new Dictionary<string, object?> { ["draftId"] = draft });

            Assert.True(JsonDocument.Parse(validated).RootElement.GetProperty("ok").GetBoolean(), validated);
            using var page = JsonDocument.Parse(listed);
            var first = page.RootElement.GetProperty("macros").EnumerateArray().Single();
            Assert.Equal("原宏", first.GetProperty("name").GetString());
            Assert.Equal(1, first.GetProperty("nodes").GetInt32());
            return true;
        });
    }

    private static async Task<string> Call(McpClient client, string name,
        Dictionary<string, object?> arguments)
    {
        var result = await client.CallToolAsync(name, arguments);
        return result.Content.OfType<TextContentBlock>().First().Text;
    }
}
