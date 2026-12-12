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

// The small macro a self-check writes into the project, and the arguments it passes to it.
internal sealed partial class McpSelfCheck
{
    /// <summary>An if, a loop and a delay: the smallest macro that needs a branch, a nested list and
    /// a number with a unit.</summary>
    private JsonObject Scenario()
    {
        static JsonObject Node(string id, string type, JsonObject parameters) => new()
        {
            ["id"] = id,
            ["type"] = type,
            ["params"] = parameters,
        };

        static JsonObject Child(params JsonObject[] nodes) => new()
        {
            ["entry"] = nodes.Length > 0 ? nodes[0]["id"]!.GetValue<string>() : string.Empty,
            ["nodes"] = new JsonArray(nodes.Cast<JsonNode?>().ToArray()),
            ["edges"] = new JsonArray(),
        };

        var branch = Node("if1", "control.if", new JsonObject
        {
            // A condition is a shape in the file, so the scenario writes one.
            ["condition"] = FormulaJson.Write(Formula.Binary(">",
                Formula.Name("sys.screenWidth"), Formula.Number(1))),
        });
        branch["lists"] = new JsonObject
        {
            ["then"] = Child(Node("then1", "control.delay", new JsonObject { ["ms"] = "200" })),
        };

        var repeat = Node("repeat1", "control.repeat", new JsonObject
        {
            ["times"] = "3",
            ["intervalMs"] = "0",
        });
        repeat["lists"] = new JsonObject
        {
            ["body"] = Child(Node("body1", "control.delay", new JsonObject { ["ms"] = "100" })),
        };

        return new JsonObject
        {
            ["name"] = _options.ScratchMacro,
            ["graph"] = new JsonObject
            {
                ["entry"] = "if1",
                ["nodes"] = new JsonArray(branch, repeat),
                ["edges"] = new JsonArray(new JsonObject
                {
                    ["id"] = "e1",
                    ["kind"] = "exec",
                    ["from"] = new JsonObject { ["node"] = "if1", ["port"] = "exec-out" },
                    ["to"] = new JsonObject { ["node"] = "repeat1", ["port"] = "exec-in" },
                }),
            },
        };
    }

    private Dictionary<string, object?> MacroArguments(string draft, JsonObject macro)
    {
        var arguments = new Dictionary<string, object?>(StringComparer.Ordinal) { ["draftId"] = draft };
        var name = Declares("whalegenie_put_macro", "macro") ? "macro" : "macroJson";
        arguments[name] = name == "macro" ? macro : macro.ToJsonString();
        return arguments;
    }
}
