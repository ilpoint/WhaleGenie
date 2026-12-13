using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using WhaleGenie.Core.Execution;
using WhaleGenie.Models;
using WhaleGenie.Storage;


namespace WhaleGenie.Mcp;

// The pages a client reads before writing: instructions, the template, the macro list and the globals.
public sealed partial class McpTools
{
    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_instructions", ReadOnly = true,
            Title = "Read the workflow"),
     Description("Returns the default writing or debugging instructions, for clients that do not show MCP prompts.")]
    public Task<CallToolResult> Instructions(
        [Description("Write or debug; write by default.")] InstructionTopic topic = InstructionTopic.Write)
        => Task.FromResult(McpErrors.Plain(
            topic == InstructionTopic.Debug ? McpPrompts.DebugMacro() : McpPrompts.WriteMacro()));

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_schema", ReadOnly = true,
            Title = "Read a file schema"),
     Description("Returns the machine-readable schema or protocol page for a WhaleGenie file: action-semantics, action-display, graph or protocol. Read it before writing a file by hand; the same documents are exposed as whalegenie://schemas/{name}.")]
    public Task<CallToolResult> Schema(
        [Description("action-semantics, action-display, graph or protocol.")] string name = "action-semantics")
        => Task.FromResult(McpFileSchemas.Read(name.Trim()) is { } text
            ? McpErrors.Plain(text)
            : McpErrors.Fail(McpErrors.BadArgument, $"There is no schema named \"{name}\".",
                "Use action-semantics, action-display, graph or protocol.", retryable: true,
                details: new { name, candidates = McpFileSchemas.Names }));

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_macro_template", ReadOnly = true,
            Title = "Empty macro"),
     Description("Returns an empty macro in the exact JSON shape whalegenie_put_macro accepts.")]
    public Task<CallToolResult> MacroTemplate(
        [Description("The macro name to put in the template.")] string name = "New macro")
        => McpErrors.RunAsync(async () => McpErrors.Ok(
            await Ui(() => new MacroItem { Name = name }.ToJson())));

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_list_macros", ReadOnly = true,
            Title = "List the macros in a draft"),
     Description("Lists the macros in an MCP draft with the total, and for each one the arguments it declares (name, type, required) and the results it hands back — which is what a call to it has to know. A long project is paged: hasMore says whether anything was left out.")]
    public Task<CallToolResult> ListMacros(
        [Description("The draft id returned by whalegenie_open_project.")] string draftId,
        [Description("How many to skip; empty starts at the first.")] int offset = 0,
        [Description("How many to return, 1 to 200; 100 by default.")] int limit = 100)
        => McpErrors.RunAsync(async () => McpErrors.Ok(await Ui(() =>
        {
            var all = drafts.Get(draftId).MacroSnapshot().Select(McpOutline.Summary).ToList();
            var from = Math.Clamp(offset, 0, all.Count);
            var size = Math.Clamp(limit <= 0 ? 100 : limit, 1, 200);
            var page = all.Skip(from).Take(size).ToList();
            return new
            {
                total = all.Count,
                offset = from,
                limit = size,
                hasMore = from + page.Count < all.Count,
                macros = page,
            };
        })));

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_get_macro", ReadOnly = true,
            Title = "Read one macro"),
     Description("Returns one macro as the JSON the package stores, triggers included: the same shape whalegenie_put_macro accepts. When only one node's parameters are wanted, whalegenie_get_node reads that node alone instead of the whole macro.")]
    public Task<CallToolResult> GetMacro(
        [Description("The draft id.")] string draftId,
        [Description("The macro name.")] string name)
        => McpErrors.RunAsync(async () =>
        {
            var draft = drafts.Get(draftId);
            var macro = await Ui(() => draft.Find(name));
            return macro is null
                ? McpErrors.Fail(McpErrors.NoSuchMacro, $"There is no macro named \"{name}\".",
                    "Call whalegenie_list_macros to see the names this draft holds.",
                    retryable: true, details: new { name })
                : McpErrors.Ok(await Ui(() => draft.MacroJson(macro)));
        });

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_get_node", ReadOnly = true,
            Title = "Read one node"),
     Description("Returns one node of a macro as the JSON the package stores, the document it sits in, and whatever validation says about that node alone. Reading one node is what a client needs before changing one parameter: fetching the whole macro for that is the cost this avoids.")]
    public Task<CallToolResult> GetNode(
        [Description("The draft id.")] string draftId,
        [Description("The macro name.")] string name,
        [Description("The node id from an outline.")] string nodeId)
        => McpErrors.RunAsync(async () =>
        {
            var answer = await Ui(() =>
            {
                var draft = drafts.Get(draftId);
                var macro = draft.Find(name);
                if (macro is null)
                {
                    return null;
                }

                // The outer macro first, then every document written inside it, level by level: the
                // label is the path a patch sends back for a node that is not in the macro itself.
                var found = FindNode(macro.Graph, nodeId);
                var scope = "main";
                foreach (var (sub, label) in Documents(macro.SubMacros, "main"))
                {
                    if (found is not null)
                    {
                        break;
                    }

                    found = FindNode(sub.Graph, nodeId);
                    scope = label;
                }

                return found is { } node
                    ? new
                    {
                        name,
                        nodeId,
                        macro = scope,
                        type = node.Type,
                        node = node.ToJson(),
                        problems = Problems(draft, name, nodeId),
                    }
                    : null;
            });

            return answer is null
                ? McpErrors.Fail(McpErrors.NoSuchMacro, $"There is no macro named \"{name}\" with node \"{nodeId}\".",
                    "Call whalegenie_get_macro and read its outline; it lists every node id.",
                    retryable: true, details: new { name, nodeId })
                : McpErrors.Ok(answer);
        });

    [McpReadOnly]
    [McpServerTool(Name = "whalegenie_get_globals", ReadOnly = true,
            Title = "Read the global declarations"),
     Description("Returns the package's global variable declarations in the shape whalegenie_set_globals takes, so a whole-list write does not have to be made blind.")]
    public Task<CallToolResult> GetGlobals(
        [Description("The draft id.")] string draftId)
        => McpErrors.RunAsync(async () => McpErrors.Ok(await Ui(() =>
        {
            var globals = drafts.Get(draftId).GlobalList();
            return new { count = globals.Count, globals };
        })));
}
