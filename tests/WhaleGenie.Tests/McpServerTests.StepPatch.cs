using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Localization;
using WhaleGenie.Mcp;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Storage;
using WhaleGenie.ViewModels;
using WhaleGenie.Views;

namespace WhaleGenie.Tests;

// Changing one node without sending the whole project back.
public partial class McpServerTests
{
    [Fact]
    public void A_client_can_change_one_node_without_resending_the_macro()
    {
        Ui.RunAsync(async () =>
        {
            var folder = Path.Combine(Path.GetTempPath(), "wg-mcp-patch-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(folder);
            try
            {
                var path = Path.Combine(folder, "project.wgmacro");
                var viewModel = new MainViewModel();
                viewModel.AddMacro(Ready("原宏"));
                viewModel.CurrentPath = path;
                TestProjectFiles.Service.Save(viewModel.Workspace, path);

                await using var loop = McpLoopback.Start(viewModel);
                await using var client = await loop.ConnectAsync();
                var draft = JsonDocument.Parse(await Call(client, "whalegenie_open_project",
                    new Dictionary<string, object?>())).RootElement.GetProperty("draftId").GetString()!;

                var put = JsonDocument.Parse(await Call(client, "whalegenie_put_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["macro"] = JsonNode.Parse("""
                            {"name":"补丁宏","graph":{"entry":"d1","nodes":[
                              {"id":"d1","type":"control.delay","params":{"ms":"100"}},
                              {"id":"r1","type":"control.repeat","params":{"times":"2","intervalMs":"0"},
                               "lists":{"body":{"entry":"b1","nodes":[
                                 {"id":"b1","type":"control.delay","params":{"ms":"5"}}],"edges":[]}}}],
                             "edges":[{"id":"e1","kind":"exec",
                               "from":{"node":"d1","port":"exec-out"},
                               "to":{"node":"r1","port":"exec-in"}}]}}
                            """),
                    })).RootElement;

                // The outline is what a patch targets: one line per node, with the id a run reports.
                var outline = put.GetProperty("outline").GetProperty("nodes").EnumerateArray().ToArray();
                Assert.Equal(2, outline.Length);
                Assert.Equal(["d1", "r1"], outline.Select(node => node.GetProperty("id").GetString() ?? string.Empty).ToArray());
                Assert.Equal("body", outline[1].GetProperty("lists")[0].GetString());

                // The macro itself is not echoed back: it is what the caller just sent.
                Assert.False(put.TryGetProperty("macro", out _));

                var patched = JsonDocument.Parse(await Call(client, "whalegenie_patch_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["name"] = "补丁宏",
                        ["operations"] = new JsonArray(new JsonObject
                        {
                            ["op"] = "setNode",
                            ["id"] = "d1",
                            ["params"] = new JsonObject { ["ms"] = "250" },
                        }),
                    })).RootElement;
                Assert.Equal(2, patched.GetProperty("nodes").GetInt32());
                Assert.Equal("setNode", patched.GetProperty("changed")[0].GetProperty("op").GetString());

                var written = JsonDocument.Parse(await Call(client, "whalegenie_get_macro",
                    new Dictionary<string, object?> { ["draftId"] = draft, ["name"] = "补丁宏" }))
                    .RootElement;
                Assert.Equal("250", written.GetProperty("graph").GetProperty("nodes")[0]
                    .GetProperty("params").GetProperty("ms").GetString());

                // An edge between ports that cannot make one is refused, and the refusal is the
                // whole story: the macro is exactly as it was, because a patch is one write or none.
                var refused = await client.CallToolAsync("whalegenie_patch_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["name"] = "补丁宏",
                        ["operations"] = new JsonArray(new JsonObject
                        {
                            ["op"] = "addEdge",
                            ["from"] = new JsonObject { ["node"] = "d1", ["port"] = "exec-out" },
                            ["to"] = new JsonObject { ["node"] = "r1", ["port"] = "param:times" },
                        }),
                    });
                Assert.True(refused.IsError == true);
                var error = JsonDocument.Parse(refused.Content.OfType<TextContentBlock>().First().Text)
                    .RootElement.GetProperty("error");
                Assert.Equal(McpErrors.BadPatch, error.GetProperty("code").GetString());

                var unchanged = JsonDocument.Parse(await Call(client, "whalegenie_get_macro",
                    new Dictionary<string, object?> { ["draftId"] = draft, ["name"] = "补丁宏" }))
                    .RootElement;
                Assert.Equal(2, unchanged.GetProperty("graph").GetProperty("nodes").GetArrayLength());
                Assert.Equal(1, unchanged.GetProperty("graph").GetProperty("edges").GetArrayLength());

                // A key that is not in the catalogue is a typo, and the code says so: a client that
                // branches on the code has to look this up rather than fix a placement.
                var mistyped = await client.CallToolAsync("whalegenie_patch_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["name"] = "补丁宏",
                        ["operations"] = new JsonArray(new JsonObject
                        {
                            ["op"] = "addNode",
                            ["type"] = "control.delai",
                        }),
                    });
                var typo = JsonDocument.Parse(mistyped.Content.OfType<TextContentBlock>().First().Text)
                    .RootElement.GetProperty("error");
                Assert.Equal(McpErrors.UnknownAction, typo.GetProperty("code").GetString());

                // What a call passes is a table, and a table is one parameter: a patch sends the rows
                // it wants, so the client is not back to resending the whole macro for one of them.
                await Call(client, "whalegenie_put_macro", new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["macro"] = JsonNode.Parse($$"""{"name":"子","graph":{{OneNode}}}"""),
                });
                await Call(client, "whalegenie_put_macro", new Dictionary<string, object?>
                {
                    ["draftId"] = draft,
                    ["macro"] = JsonNode.Parse("""
                        {"name":"补丁宏","graph":{"entry":"c1","nodes":[
                          {"id":"c1","type":"control.runMacro","params":{"macro":"子","arguments":[
                             {"name":"次数","value":"1"},
                             {"name":"标签","value":"甲"}]}}],"edges":[]}}
                        """),
                });
                var rows = JsonDocument.Parse(await Call(client, "whalegenie_patch_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["name"] = "补丁宏",
                        ["operations"] = new JsonArray(new JsonObject
                        {
                            ["op"] = "setNode",
                            ["id"] = "c1",
                            ["params"] = new JsonObject
                            {
                                ["arguments"] = new JsonArray(
                                    new JsonObject
                                    {
                                        ["name"] = "次数",
                                        ["value"] = new JsonObject { ["name"] = "n" },
                                    },
                                    new JsonObject { ["name"] = "备注", ["value"] = "乙" }),
                            },
                        }),
                    })).RootElement;
                Assert.Equal("setNode", rows.GetProperty("changed")[0].GetProperty("op").GetString());
                Assert.Equal("c1", rows.GetProperty("changed")[0].GetProperty("nodeId").GetString());
                var table = JsonDocument.Parse(await Call(client, "whalegenie_get_macro",
                    new Dictionary<string, object?> { ["draftId"] = draft, ["name"] = "补丁宏" }))
                    .RootElement.GetProperty("graph").GetProperty("nodes")[0].GetProperty("params")
                    .GetProperty("arguments").EnumerateArray().ToArray();
                Assert.Equal(2, table.Length);
                Assert.Equal("次数", table[0].GetProperty("name").GetString());
                // A client sends the shape; the macro keeps it as it is, so a reader never has
                // to know how a name would have been spelled to see that it is one.
                Assert.Equal("n", table[0].GetProperty("value").GetProperty("name").GetString());
                Assert.Equal("备注", table[1].GetProperty("name").GetString());

                // A window rule is a record, and a node carries it whole: addNode writes the node,
                // setNode replaces the record, and neither needs the rest of the macro.
                var withWindow = JsonDocument.Parse(await Call(client, "whalegenie_patch_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["name"] = "补丁宏",
                        ["operations"] = new JsonArray(new JsonObject
                        {
                            ["op"] = "addNode",
                            ["id"] = "w1",
                            ["type"] = "window.activate",
                            ["params"] = new JsonObject
                            {
                                ["window"] = new JsonObject
                                {
                                    ["title"] = "记事本",
                                    ["how"] = "contains",
                                },
                            },
                        }),
                    })).RootElement;
                var added = withWindow.GetProperty("outline").GetProperty("nodes").EnumerateArray()
                    .Single(node => node.GetProperty("id").GetString() == "w1");
                Assert.Equal("window.activate", added.GetProperty("type").GetString());
                var rule = JsonDocument.Parse(await Call(client, "whalegenie_patch_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["name"] = "补丁宏",
                        ["operations"] = new JsonArray(new JsonObject
                        {
                            ["op"] = "setNode",
                            ["id"] = "w1",
                            ["params"] = new JsonObject
                            {
                                ["window"] = new JsonObject
                                {
                                    ["title"] = "计算器",
                                    ["how"] = "equal",
                                },
                            },
                        }),
                    })).RootElement;
                Assert.Equal(1, rule.GetProperty("changed").GetArrayLength());

                // The macro comes back when it is asked for, which is the one time it is wanted.
                var echoed = JsonDocument.Parse(await Call(client, "whalegenie_put_macro",
                    new Dictionary<string, object?>
                    {
                        ["draftId"] = draft,
                        ["macro"] = JsonNode.Parse($$"""{"name":"补丁宏","graph":{{OneNode}}}"""),
                        ["includeMacro"] = true,
                    })).RootElement;
                Assert.True(echoed.TryGetProperty("macro", out _));

                await loop.StopAsync();
            }
            finally
            {
                Directory.Delete(folder, true);
            }

            return true;
        });
    }
}
