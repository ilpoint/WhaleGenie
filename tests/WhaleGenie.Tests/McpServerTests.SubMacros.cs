using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using WhaleGenie.Core.Execution;
using WhaleGenie.Localization;
using WhaleGenie.Mcp;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Storage;
using WhaleGenie.ViewModels;
using WhaleGenie.Views;

namespace WhaleGenie.Tests;

// A sub-macro below the first level, read and patched through its path.
public partial class McpServerTests
{
    [Fact]
    public void A_submacro_s_nodes_can_be_read_and_patched()
    {
        Ui.RunAsync(async () =>
        {
            await using var loop = McpLoopback.Start(new MainViewModel());
            await using var client = await loop.ConnectAsync();

            var draft = await Draft(client);
            var put = JsonDocument.Parse(await Call(client, "whalegenie_put_macro",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["macro"] = JsonNode.Parse("""
                        {"name":"外面","graph":{"entry":"o1","nodes":[
                           {"id":"o1","type":"control.delay","params":{"ms":"1"}}],"edges":[]},
                         "subMacros":[{"name":"里面","graph":{"entry":"i1","nodes":[
                           {"id":"i1","type":"control.delay","params":{"ms":"2"}}],"edges":[]}}]}
                        """),
                })).RootElement;

            var outline = put.GetProperty("outline");
            Assert.Equal("o1", outline.GetProperty("entry").GetString());
            Assert.Equal("里面", outline.GetProperty("subMacros")[0].GetProperty("name").GetString());
            var inner = outline.GetProperty("subMacros")[0].GetProperty("nodes").GetInt32() == 1
                ? "i1"
                : "missing";
            Assert.Equal("i1", inner);

            var node = JsonDocument.Parse(await Call(client, "whalegenie_get_node",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["name"] = "外面",
                    ["nodeId"] = inner,
                })).RootElement;
            Assert.Equal("sub:里面", node.GetProperty("macro").GetString());
            Assert.Equal("control.delay", node.GetProperty("type").GetString());

            // A parameter inside the submacro, changed where it lives.
            var patched = await Wrote(client, "whalegenie_patch_macro", new Dictionary<string, object?>
            {
                ["draftId"] = draft,
                ["name"] = "外面",
                ["operations"] = JsonNode.Parse(
                    "[{\"op\":\"setNode\",\"macro\":\"sub:里面\",\"id\":\"" + inner
                    + "\",\"params\":{\"ms\":900}}]"),
            });
            Assert.Contains("setNode", patched, StringComparison.Ordinal);

            var macro = JsonDocument.Parse(await Call(client, "whalegenie_get_macro",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["name"] = "外面",
                })).RootElement;
            Assert.Equal("900", macro.GetProperty("subMacros")[0].GetProperty("graph")
                .GetProperty("nodes")[0].GetProperty("params").GetProperty("ms").GetRawText());
            // A graph keeps a parameter as it was written: the text the client sent, not a number.
            Assert.Equal("1", macro.GetProperty("graph").GetProperty("nodes")[0]
                .GetProperty("params").GetProperty("ms").GetString());

            var missing = await client.CallToolAsync("whalegenie_patch_macro",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["name"] = "外面",
                    ["operations"] = JsonNode.Parse(
                        "[{\"op\":\"setNode\",\"macro\":\"sub:没有\",\"id\":\"abcd\",\"params\":{\"ms\":1}}]"),
                });
            Assert.True(missing.IsError);
            Assert.Contains("submacro", missing.Content.OfType<TextContentBlock>().First().Text,
                StringComparison.OrdinalIgnoreCase);

            await loop.StopAsync();
            return true;
        });
    }

    [Fact]
    public void A_submacro_below_the_first_level_is_reached_by_its_path()
    {
        Ui.RunAsync(async () =>
        {
            await using var loop = McpLoopback.Start(new MainViewModel());
            await using var client = await loop.ConnectAsync();

            var draft = await Draft(client);
            await Wrote(client, "whalegenie_put_macro", new Dictionary<string, object?>
            {
                ["draftId"] = draft,
                ["macro"] = JsonNode.Parse("""
                    {"name":"外面","graph":{"entry":"o1","nodes":[
                       {"id":"o1","type":"control.delay","params":{"ms":"1"}}],"edges":[]},
                     "subMacros":[{"name":"里面","graph":{"entry":"i1","nodes":[
                       {"id":"i1","type":"control.delay","params":{"ms":"2"}}],"edges":[]},
                       "subMacros":[{"name":"更里面","graph":{"entry":"d1","nodes":[
                         {"id":"d1","type":"control.delay","params":{"ms":"3"}}],"edges":[]}}]}]}
                    """),
            });

            // The outline names the first level; a node further down is read by the id the client
            // wrote, and the answer says which document it sits in.
            var node = JsonDocument.Parse(await Call(client, "whalegenie_get_node",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["name"] = "外面",
                    ["nodeId"] = "d1",
                })).RootElement;
            Assert.Equal("sub:里面/sub:更里面", node.GetProperty("macro").GetString());

            await Wrote(client, "whalegenie_patch_macro", new Dictionary<string, object?>
            {
                ["draftId"] = draft,
                ["name"] = "外面",
                ["operations"] = JsonNode.Parse(
                    "[{\"op\":\"setNode\",\"macro\":\"sub:里面/sub:更里面\",\"id\":\"d1\","
                    + "\"params\":{\"ms\":4}}]"),
            });

            var macro = JsonDocument.Parse(await Call(client, "whalegenie_get_macro",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["name"] = "外面",
                })).RootElement;
            var nested = macro.GetProperty("subMacros")[0].GetProperty("subMacros")[0]
                .GetProperty("graph").GetProperty("nodes")[0]
                .GetProperty("params").GetProperty("ms").GetRawText();
            Assert.Equal("4", nested);

            var missing = await client.CallToolAsync("whalegenie_patch_macro",
                new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["name"] = "外面",
                    ["operations"] = JsonNode.Parse(
                        "[{\"op\":\"setNode\",\"macro\":\"sub:里面/sub:没有\",\"id\":\"abcd\","
                        + "\"params\":{\"ms\":1}}]"),
                });
            Assert.True(missing.IsError);

            await loop.StopAsync();
            return true;
        });
    }

    private static async Task<string> Wrote(McpClient client, string name,
        Dictionary<string, object?> arguments)
    {
        var result = await client.CallToolAsync(name, arguments);
        var text = result.Content.OfType<TextContentBlock>().First().Text;
        // The protocol leaves isError unset on success, so it is null rather than false.
        Assert.True(result.IsError is not true, $"isError={result.IsError}; {text}");
        return text;
    }

    private static async Task<string> Draft(McpClient client)
        => JsonDocument.Parse(await Call(client, "whalegenie_open_project",
            new Dictionary<string, object?>())).RootElement.GetProperty("draftId").GetString()!;
}
