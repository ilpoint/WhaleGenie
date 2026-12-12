using System.Collections.Generic;
using System.ComponentModel;
using System.Linq;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace WhaleGenie.Mcp;

// Changing a draft: putting a macro, patching one, deleting one and setting the globals.
public sealed partial class McpTools
{
    [McpAudited(Handled = true)]
    [McpServerTool(Name = "whalegenie_put_macro", Destructive = true,
            Title = "Write a whole macro"),
     Description("Adds or replaces a whole macro in a draft. The object has the same shape as whalegenie_get_macro: name, the trigger fields, arguments, returns and graph. The answer carries the outline of what was written (the entry, every node's id and type, every edge) and what validation says, split into blocking problems and hints. The macro itself is not echoed back unless includeMacro is set; use whalegenie_patch_macro to change one thing in a long macro instead of sending it again.")]
    public Task<CallToolResult> PutMacro(
        [Description("The draft id.")] string draftId,
        [Description("The macro as a JSON object: name, trigger fields, arguments, returns and graph. graph is {entry, nodes:[{id,type,x,y,title,params,lists}], edges:[{id,kind,from:{node,port},to:{node,port}}]}; a node id is unique in its graph, and the entry is the node execution starts at.")] JsonObject macro,
        [Description("Also returns the whole macro. Off by default, because it is what the caller just sent.")] bool includeMacro = false)
        => McpErrors.RunAsync(async () =>
        {
            var draft = drafts.Get(draftId);
            var put = await Ui(() => draft.Put(macro));
            var written = put.Macro;
            var validation = await Ui(() => McpDraftStore.Validate(draft));
            var outline = await Ui(() => McpOutline.Of(written));
            return includeMacro
                ? McpErrors.Ok(new
                {
                    name = written.Name,
                    nodes = written.Graph.Nodes.Count,
                    outline,
                    validation = Shape(validation),
                    macro = await Ui(() => draft.MacroJson(written)),
                })
                : McpErrors.Ok(new
                {
                    name = written.Name,
                    nodes = written.Graph.Nodes.Count,
                    outline,
                    validation = Shape(validation),
                });
        });

    [McpAudited(Handled = true)]
    [McpServerTool(Name = "whalegenie_patch_macro", Destructive = true,
            Title = "Change part of a macro"),
     Description("Changes a macro without sending it again: one operation per change, applied in order. addNode puts an action on the graph, removeNode takes one out with its edges, setNode changes a node's title, place, parameters or input pins, addEdge joins two ports, removeEdge takes a connection out, setEntry says where execution starts, setList replaces a container's child graph; macro changes the macro's own fields and declare its arguments and results. A value is a shape, not a line of text: a string is the text it is, a number is a number, and a name or an operation is sent as the object a macro file writes, such as {\"name\":\"count\"} or {\"op\":\"+\",\"left\":1,\"right\":2}. A patch is one write or none — if any operation does not fit, nothing changes and the refusal says which operation and why.")]
    public Task<CallToolResult> PatchMacro(
        [Description("The draft id.")] string draftId,
        [Description("The macro name.")] string name,
        [Description("The operations: {op:\"addNode\",id?,type,x?,y?,title?,params?,lists?}, {op:\"removeNode\",id}, {op:\"setNode\",id,title?,x?,y?,params?,meta?,pins?} (a parameter set to null is taken out; pins is the whole list of parameters the node shows an input pin for that the action does not give one by default), {op:\"addEdge\",id?,kind?,from:{node,port},to:{node,port}} (an execution edge goes exec-out to exec-in; a data edge goes result:<key> to param:<name>, both ports ones the actions declare, the value has to fit the parameter, and no other edge may feed it yet), {op:\"removeEdge\",id}, {op:\"setEntry\",node}, {op:\"setList\",node,list,graph}, {op:\"macro\",...} or {op:\"declare\",...}. An operation on a node inside a submacro also carries \"macro\" with the label the outline prints for it: \"sub:<name>\", or a path such as \"sub:a/sub:b\" for one written inside another. Without it the operation means the macro's own graph.")] JsonArray operations,
        [Description("Also returns the whole macro. Off by default, because the outline already says what it holds.")] bool includeMacro = false,
        [Description("Returns the outline of the graph after the patch. On by default; turn it off when only the changed list is needed.")] bool includeOutline = true)
        => McpErrors.RunAsync(async () =>
        {
            var draft = drafts.Get(draftId);
            var macro = await Ui(() => draft.Find(name));
            if (macro is null)
            {
                return McpErrors.Fail(McpErrors.NoSuchMacro, $"There is no macro named \"{name}\".",
                    "Call whalegenie_list_macros to see the names this draft holds.",
                    retryable: true, details: new { name });
            }

            var outcome = await Ui(() => McpPatches.Apply(macro, operations));
            if (outcome.Refused is { } refusal)
            {
                return McpErrors.Fail(refusal.Code, refusal.Message, refusal.Hint,
                    refusal.Retryable, refusal.Details);
            }

            var patched = outcome.Macro!;
            await Ui(() => draft.Put(patched.ToJson()));

            var written = await Ui(() => draft.Find(name)) ?? patched;
            var validation = await Ui(() => McpDraftStore.Validate(draft));
            var outline = await Ui(() => McpOutline.Of(written));
            var changed = outcome.Touches
                .Select(touch => new
                {
                    op = touch.Op,
                    nodeId = touch.NodeId,
                    edgeId = touch.EdgeId,
                    field = touch.Field,
                })
                .ToList();
            // What a patch answers with is decided by what the caller asked for: the outline of a
            // large graph is most of the answer, and a client that only wants to know what changed
            // should not pay for it on every call.
            var answer = new Dictionary<string, object?>
            {
                ["name"] = written.Name,
                ["nodes"] = written.Graph.Nodes.Count,
                ["changed"] = changed,
                ["validation"] = Shape(validation),
            };

            if (includeOutline)
            {
                answer["outline"] = outline;
            }

            if (includeMacro)
            {
                answer["macro"] = await Ui(() => draft.MacroJson(written));
            }

            return McpErrors.Ok(answer);
        });

    [McpAudited(Handled = true)]
    [McpServerTool(Name = "whalegenie_delete_macro", Destructive = true,
            Title = "Delete one macro"),
     Description("Deletes one macro from a draft; nothing is written to the project until whalegenie_apply.")]
    public Task<CallToolResult> DeleteMacro(
        [Description("The draft id.")] string draftId,
        [Description("The macro name.")] string name)
        => McpErrors.RunAsync(async () => McpErrors.Ok(await Ui(() =>
        {
            var draft = drafts.Get(draftId);
            draft.Delete(name);
            return new { deleted = name, macroCount = draft.MacroSnapshot().Count };
        })));

    [McpAudited(Handled = true)]
    [McpServerTool(Name = "whalegenie_set_globals", Destructive = true,
            Title = "Replace the global variables"),
     Description("Replaces the global variable declarations in a draft. Each entry is {name, type, default, description}.")]
    public Task<CallToolResult> SetGlobals(
        [Description("The draft id.")] string draftId,
        [Description("The declarations as a JSON array of {name,type,default,description} objects.")] JsonArray globals)
        => McpErrors.RunAsync(async () =>
        {
            var draft = drafts.Get(draftId);
            await Ui(() =>
            {
                draft.SetGlobals(globals);
                return true;
            });
            return McpErrors.Ok(new { count = draft.Globals.Count });
        });
}
