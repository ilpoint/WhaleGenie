using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Editor;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Projects;

namespace WhaleGenie.Tests;

/// <summary>
/// The right inspector of the graph page over the real pipe: the variables the open workflow reads
/// and declares, its own settings, and the one command that changes them. A loose graph file has
/// no workflow behind it, and a workflow inside a package keeps the name it was written with.
/// </summary>
public class GraphInspectorBridgeTests
{
    private sealed class RecordingChannel : IBridgeChannel
    {
        public List<string> Sent { get; } = [];

        public event Action<string>? MessageFromWeb;

        public Task SendToWebAsync(string json)
        {
            Sent.Add(json);
            return Task.CompletedTask;
        }

        public void Receive(string json) => MessageFromWeb?.Invoke(json);
    }

    /// <summary>A server with the bridge on it and no file or package store, so nothing can be written.</summary>
    private static (BridgeServer Server, RecordingChannel Channel) Host(
        ProjectWorkspace? workspace, GraphDocumentService graphs)
    {
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(graphs, workspace));
        return (server, channel);
    }

    private static async Task<JsonElement> Call(BridgeServer server, RecordingChannel channel,
        string method, string parameters = "{}")
    {
        var index = channel.Sent.Count;
        await server.AcceptAsync("{\"id\":" + (index + 1) + ",\"method\":\"" + method
            + "\",\"params\":" + parameters + "}");
        return JsonDocument.Parse(channel.Sent[index]).RootElement;
    }

    private static Task<JsonElement> Setting(BridgeServer server, RecordingChannel channel,
        string parameters)
        => Call(server, channel, "graph.setting", parameters);

    private static GraphNode Reads(string id, string name) => new()
    {
        Id = id,
        Type = "control.delay",
        Parameters = new JsonObject { ["ms"] = new JsonObject { ["name"] = name } },
    };

    private static MacroGraph Graph()
    {
        var graph = new MacroGraph { Entry = "a" };
        graph.Nodes.Add(Reads("a", "total"));
        graph.Nodes.Add(Reads("b", "total"));
        graph.Nodes.Add(Reads("c", "alpha"));
        return graph;
    }

    private static (ProjectWorkspace Workspace, MacroItem Macro) Project()
    {
        var workspace = new ProjectWorkspace();
        var macro = new MacroItem
        {
            Name = "graphed",
            Description = "counts",
            Group = "work",
            ToggleKey = "F9",
            DelayScale = 2,
        };
        macro.Parameters.Add(new MacroParameter
        {
            Name = "total",
            Type = ValueKind.Number,
            Required = false,
            Default = Formula.Text("hi"),
            Description = "how many",
        });
        macro.Parameters[0].Fields.Add(new MacroField { Name = "x", Type = ValueKind.Number });
        macro.Parameters.Add(new MacroParameter { Name = "alpha" });
        macro.Results.Add(new MacroResult { Name = "rows", Description = "what it found" });
        macro.Locals.Add(new MacroLocalVariable { Name = "count" });
        macro.Graph = Graph();
        workspace.AddMacro(macro);
        workspace.AddMacro(new MacroItem { Name = "other" });
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "key",
            MacroName = "graphed",
            Spec = new KeySpec("F1"),
        });
        workspace.Triggers.Entries.Add(new TriggerEntry
        {
            Id = "elsewhere",
            MacroName = "other",
            Spec = new KeySpec("F2"),
        });
        return (workspace, macro);
    }

    private static (BridgeServer Server, RecordingChannel Channel, GraphDocumentService Graphs)
        Open(ProjectWorkspace? workspace, MacroItem? macro)
    {
        var graphs = new GraphDocumentService();
        if (macro is null)
        {
            graphs.Load(Graph());
        }
        else
        {
            graphs.LoadMacro(macro, null);
        }

        var (server, channel) = Host(workspace, graphs);
        return (server, channel, graphs);
    }

    private static List<string?> Names(JsonElement rows)
        => [.. rows.EnumerateArray().Select(row => row.GetProperty("name").GetString())];

    [Fact]
    public async Task The_variables_list_what_the_nodes_read_and_what_the_workflow_declares()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        var result = (await Call(server, channel, "graph.variables")).GetProperty("result");

        Assert.Equal("graphed", result.GetProperty("macro").GetString());
        Assert.Equal(new[] { "alpha", "total" }, Names(result.GetProperty("used")));
        var total = result.GetProperty("used").EnumerateArray()
            .Single(row => row.GetProperty("name").GetString() == "total");
        Assert.Equal("Parameter", total.GetProperty("origin").GetString());
        Assert.Equal("number", total.GetProperty("type").GetString());
        Assert.Equal("total", total.GetProperty("display").GetString());
        var uses = total.GetProperty("uses").EnumerateArray().ToList();
        Assert.Equal(new[] { "a", "b" }, uses.Select(use => use.GetProperty("nodeId").GetString()));
        Assert.All(uses, use => Assert.False(string.IsNullOrWhiteSpace(use.GetProperty("label").GetString())));
        Assert.Equal(new[] { "alpha", "count", "rows", "total" },
            Names(result.GetProperty("declared")).Order(StringComparer.Ordinal));
        Assert.True(result.GetProperty("readable").GetInt32() > 4);
    }

    [Fact]
    public async Task A_loose_graph_file_lists_what_its_nodes_read_and_declares_nothing()
    {
        var (server, channel, _) = Open(null, null);

        var result = (await Call(server, channel, "graph.variables")).GetProperty("result");

        Assert.Equal(string.Empty, result.GetProperty("macro").GetString());
        Assert.Empty(result.GetProperty("used").EnumerateArray());
        Assert.Empty(result.GetProperty("declared").EnumerateArray());
        Assert.True(result.GetProperty("readable").GetInt32() > 0);
    }

    [Fact]
    public async Task The_settings_of_a_project_macro_are_read_from_the_macro()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        var result = (await Call(server, channel, "graph.settings")).GetProperty("result");

        Assert.Equal("graphed", result.GetProperty("macro").GetString());
        Assert.True(result.GetProperty("editable").GetBoolean());
        Assert.True(result.GetProperty("nameEditable").GetBoolean());
        Assert.False(result.GetProperty("isNew").GetBoolean());
        Assert.Equal("graphed", result.GetProperty("name").GetString());
        Assert.Equal(string.Empty, result.GetProperty("nameProblem").GetString());
        Assert.Equal("counts", result.GetProperty("description").GetString());
        Assert.Equal("work", result.GetProperty("group").GetString());
        Assert.True(result.GetProperty("followInputLimit").GetBoolean());
        Assert.Equal(InputLimit.Usual, result.GetProperty("inputLimit").GetInt32());
        Assert.Equal("F9", result.GetProperty("toggleKey").GetString());
        Assert.Equal(2d, result.GetProperty("delayScale").GetDouble());
        var parameter = result.GetProperty("parameters").EnumerateArray()
            .Single(row => row.GetProperty("name").GetString() == "total");
        Assert.Equal("number", parameter.GetProperty("type").GetString());
        Assert.False(parameter.GetProperty("required").GetBoolean());
        Assert.Equal(Formula.Word(macro.Parameters[0].Default), parameter.GetProperty("default").GetString());
        Assert.Equal("how many", parameter.GetProperty("description").GetString());
        Assert.Equal("Value", parameter.GetProperty("valueForm").GetString());
        var part = Assert.Single(parameter.GetProperty("defaultParts").EnumerateArray());
        Assert.Equal("text", part.GetProperty("kind").GetString());
        Assert.Equal("hi", part.GetProperty("text").GetString());
        var field = Assert.Single(parameter.GetProperty("fields").EnumerateArray());
        Assert.Equal("x", field.GetProperty("name").GetString());
        Assert.Equal("number", field.GetProperty("type").GetString());
        var declared = Assert.Single(result.GetProperty("results").EnumerateArray());
        Assert.Equal("rows", declared.GetProperty("name").GetString());
        Assert.Equal("what it found", declared.GetProperty("description").GetString());
    }

    [Fact]
    public async Task A_new_macro_is_editable_and_says_so()
    {
        var (workspace, _) = Project();
        var fresh = new MacroItem { Name = "Macro 9" };
        fresh.Graph = Graph();
        var graphs = new GraphDocumentService();
        graphs.StartNew(fresh);
        var (server, channel) = Host(workspace, graphs);

        var result = (await Call(server, channel, "graph.settings")).GetProperty("result");

        Assert.True(result.GetProperty("editable").GetBoolean());
        Assert.True(result.GetProperty("nameEditable").GetBoolean());
        Assert.True(result.GetProperty("isNew").GetBoolean());
        Assert.Equal("Macro 9", result.GetProperty("name").GetString());
        Assert.Equal(string.Empty, result.GetProperty("nameProblem").GetString());
    }

    [Fact]
    public async Task A_macro_out_of_a_package_keeps_the_name_it_was_written_with()
    {
        var (workspace, _) = Project();
        var packed = new MacroItem { Name = "packed" };
        packed.Graph = Graph();
        var graphs = new GraphDocumentService();
        graphs.LoadMacro(packed, Path.Combine(Path.GetTempPath(), "packed.wgmacro"));
        var (server, channel) = Host(workspace, graphs);

        var result = (await Call(server, channel, "graph.settings")).GetProperty("result");
        var refused = await Setting(server, channel,
            """{"kind":"field","field":"name","value":"renamed"}""");

        Assert.True(result.GetProperty("editable").GetBoolean());
        Assert.False(result.GetProperty("nameEditable").GetBoolean());
        Assert.Equal("packed", result.GetProperty("name").GetString());
        Assert.False(refused.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.BadArgument,
            refused.GetProperty("error").GetProperty("code").GetString());
        Assert.Equal("packed", packed.Name);
    }

    [Fact]
    public async Task A_loose_graph_file_has_no_settings_and_takes_none()
    {
        var (server, channel, _) = Open(null, null);

        var result = (await Call(server, channel, "graph.settings")).GetProperty("result");
        var refused = await Setting(server, channel, """{"kind":"field","field":"group","value":"x"}""");

        Assert.False(result.GetProperty("editable").GetBoolean());
        Assert.False(result.GetProperty("nameEditable").GetBoolean());
        Assert.Equal(string.Empty, result.GetProperty("macro").GetString());
        Assert.Equal(string.Empty, result.GetProperty("name").GetString());
        Assert.Equal(string.Empty, result.GetProperty("nameProblem").GetString());
        Assert.Equal(0, result.GetProperty("inputLimit").GetInt32());
        Assert.Empty(result.GetProperty("parameters").EnumerateArray());
        Assert.Empty(result.GetProperty("results").EnumerateArray());
        Assert.False(refused.GetProperty("ok").GetBoolean());
        Assert.Equal(BridgeErrors.BadArgument,
            refused.GetProperty("error").GetProperty("code").GetString());
    }

    [Fact]
    public async Task A_name_that_is_empty_or_already_taken_is_called_out()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        macro.Name = "  ";
        var empty = (await Call(server, channel, "graph.settings")).GetProperty("result");
        macro.Name = " Other ";
        var taken = (await Call(server, channel, "graph.settings")).GetProperty("result");

        Assert.Equal(Strings.Get("Editor.Problem.EmptyMacroName"),
            empty.GetProperty("nameProblem").GetString());
        Assert.Equal(Strings.Format("Editor.Problem.DuplicateMacroName", "Other"),
            taken.GetProperty("nameProblem").GetString());
    }

    [Fact]
    public async Task Every_field_of_the_workflow_is_written()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        await Setting(server, channel, """{"kind":"field","field":"description","value":"a new sentence"}""");
        await Setting(server, channel, """{"kind":"field","field":"group","value":"play"}""");
        var own = await Setting(server, channel,
            """{"kind":"field","field":"followInputLimit","flag":false}""");
        var high = await Setting(server, channel, """{"kind":"field","field":"inputLimit","number":1500}""");
        var low = await Setting(server, channel, """{"kind":"field","field":"inputLimit","number":-5}""");
        await Setting(server, channel, """{"kind":"field","field":"toggleKey","value":" Ctrl+F9 "}""");
        var slow = await Setting(server, channel, """{"kind":"field","field":"delayScale","number":0.01}""");
        var fast = await Setting(server, channel, """{"kind":"field","field":"delayScale","number":50}""");
        var follow = await Setting(server, channel,
            """{"kind":"field","field":"followInputLimit","flag":true}""");

        Assert.Equal("a new sentence", macro.Description);
        Assert.Equal("play", macro.Group);
        Assert.Equal(InputLimit.Usual, own.GetProperty("result").GetProperty("inputLimit").GetInt32());
        Assert.False(own.GetProperty("result").GetProperty("followInputLimit").GetBoolean());
        Assert.Equal(999, high.GetProperty("result").GetProperty("inputLimit").GetInt32());
        Assert.Equal(0, low.GetProperty("result").GetProperty("inputLimit").GetInt32());
        Assert.Equal("Ctrl+F9", macro.ToggleKey);
        Assert.Equal(0.1, slow.GetProperty("result").GetProperty("delayScale").GetDouble());
        Assert.Equal(10d, fast.GetProperty("result").GetProperty("delayScale").GetDouble());
        Assert.True(follow.GetProperty("result").GetProperty("followInputLimit").GetBoolean());
        Assert.Null(macro.InputRate);
    }

    [Fact]
    public async Task Renaming_carries_the_trigger_entries_and_refuses_an_empty_or_taken_name()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        var empty = await Setting(server, channel, """{"kind":"field","field":"name","value":"   "}""");
        var taken = await Setting(server, channel, """{"kind":"field","field":"name","value":" Other "}""");
        var renamed = await Setting(server, channel, """{"kind":"field","field":"name","value":" Renamed "}""");
        var triggers = (await Call(server, channel, "graph.triggers")).GetProperty("result");

        Assert.False(empty.GetProperty("ok").GetBoolean());
        Assert.Equal(Strings.Get("Editor.Problem.EmptyMacroName"),
            empty.GetProperty("error").GetProperty("message").GetString());
        Assert.False(taken.GetProperty("ok").GetBoolean());
        Assert.Equal(Strings.Format("Editor.Problem.DuplicateMacroName", "Other"),
            taken.GetProperty("error").GetProperty("message").GetString());
        Assert.Equal("Renamed", renamed.GetProperty("result").GetProperty("name").GetString());
        Assert.Equal("Renamed", macro.Name);
        Assert.Equal("key", Assert.Single(workspace.Triggers.ForMacro("Renamed")).Id);
        Assert.Empty(workspace.Triggers.ForMacro("graphed"));
        Assert.Equal("elsewhere", Assert.Single(workspace.Triggers.ForMacro("other")).Id);
        Assert.Equal("key",
            Assert.Single(triggers.GetProperty("entries").EnumerateArray()).GetProperty("id").GetString());
    }

    [Fact]
    public async Task Parameters_are_added_written_moved_and_removed()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        await Setting(server, channel, """{"kind":"declaration","family":"parameter","action":"add"}""");
        foreach (var command in new[]
                 {
                     """{"kind":"declaration","family":"parameter","action":"patch","index":2,"field":"name","value":" extra "}""",
                     """{"kind":"declaration","family":"parameter","action":"patch","index":2,"field":"type","value":"Number"}""",
                     """{"kind":"declaration","family":"parameter","action":"patch","index":2,"field":"required","value":"false"}""",
                     """{"kind":"declaration","family":"parameter","action":"patch","index":2,"field":"description","value":"more"}""",
                 })
        {
            await Setting(server, channel, command);
        }

        var withDefault = await Setting(server, channel,
            """{"kind":"declaration","family":"parameter","action":"patch","index":2,"field":"default","value":"ignored","parts":[{"kind":"text","text":"a "},{"kind":"name","name":"total"}]}""");
        var added = macro.Parameters[2];
        var moved = await Setting(server, channel,
            """{"kind":"declaration","family":"parameter","action":"move","index":2,"offset":-1}""");
        await Setting(server, channel,
            """{"kind":"declaration","family":"parameter","action":"remove","index":1}""");

        Assert.Equal("extra", added.Name);
        Assert.Equal(ValueKind.Number, added.Type);
        Assert.False(added.Required);
        Assert.Equal("more", added.Description);
        var parts = withDefault.GetProperty("result").GetProperty("parameters").EnumerateArray()
            .Last().GetProperty("defaultParts").EnumerateArray().ToList();
        Assert.Equal(new[] { "text", "name" }, parts.Select(part => part.GetProperty("kind").GetString()));
        Assert.Equal("total", parts[1].GetProperty("name").GetString());
        Assert.Equal(new[] { "total", "extra", "alpha" },
            Names(moved.GetProperty("result").GetProperty("parameters")));
        Assert.Equal(new[] { "total", "alpha" }, macro.Parameters.Select(parameter => parameter.Name));
    }

    [Fact]
    public async Task Results_and_the_fields_of_a_record_declaration_are_written()
    {
        var (workspace, macro) = Project();
        var (server, channel, _) = Open(workspace, macro);

        foreach (var command in new[]
                 {
                     """{"kind":"declaration","family":"result","action":"add"}""",
                     """{"kind":"declaration","family":"result","action":"patch","index":1,"field":"name","value":" lines "}""",
                     """{"kind":"declaration","family":"result","action":"patch","index":1,"field":"type","value":"list"}""",
                     """{"kind":"declaration","family":"result","action":"patch","index":1,"field":"description","value":"all of them"}""",
                     """{"kind":"declaration","family":"result","action":"fieldAdd","index":1}""",
                     """{"kind":"declaration","family":"result","action":"fieldPatch","index":1,"fieldIndex":0,"field":"name","value":" id "}""",
                     """{"kind":"declaration","family":"parameter","action":"fieldAdd","index":0}""",
                     """{"kind":"declaration","family":"parameter","action":"fieldPatch","index":0,"fieldIndex":1,"field":"name","value":" y "}""",
                     """{"kind":"declaration","family":"parameter","action":"fieldPatch","index":0,"fieldIndex":1,"field":"type","value":"bool"}""",
                     """{"kind":"declaration","family":"parameter","action":"fieldRemove","index":0,"fieldIndex":0}""",
                 })
        {
            await Setting(server, channel, command);
        }

        var moved = await Setting(server, channel,
            """{"kind":"declaration","family":"result","action":"move","index":1,"offset":-1}""");
        await Setting(server, channel, """{"kind":"declaration","family":"result","action":"remove","index":0}""");

        Assert.Equal(new[] { "lines", "rows" }, Names(moved.GetProperty("result").GetProperty("results")));
        Assert.Equal("rows", Assert.Single(macro.Results).Name);
        var field = Assert.Single(macro.Parameters[0].Fields);
        Assert.Equal("y", field.Name);
        Assert.Equal(ValueKind.Bool, field.Type);
    }

    [Fact]
    public async Task A_refused_command_changes_nothing_and_an_accepted_one_writes_no_file()
    {
        var (workspace, macro) = Project();
        var (server, channel, graphs) = Open(workspace, macro);
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-inspector-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        try
        {
            foreach (var command in new[]
                     {
                         "\"not an object\"",
                         """{"kind":"teleport"}""",
                         """{"kind":"field","field":"colour","value":"red"}""",
                         """{"kind":"field","field":"inputLimit"}""",
                         """{"kind":"declaration","family":"locals","action":"add"}""",
                         """{"kind":"declaration","family":"parameter","action":"teleport","index":0}""",
                         """{"kind":"declaration","family":"parameter","action":"patch","index":9,"field":"name","value":"x"}""",
                         """{"kind":"declaration","family":"parameter","action":"patch","index":0,"field":"colour","value":"x"}""",
                         """{"kind":"declaration","family":"result","action":"remove","index":4}""",
                         """{"kind":"declaration","family":"parameter","action":"move","index":0,"offset":-1}""",
                         """{"kind":"declaration","family":"parameter","action":"fieldPatch","index":0,"fieldIndex":7,"field":"name","value":"x"}""",
                         """{"kind":"declaration","family":"parameter","action":"fieldRemove","index":0,"fieldIndex":7}""",
                     })
            {
                var refused = await Setting(server, channel, command);
                Assert.False(refused.GetProperty("ok").GetBoolean());
                Assert.Equal(BridgeErrors.BadArgument,
                    refused.GetProperty("error").GetProperty("code").GetString());
            }

            Assert.False(graphs.IsDirty);
            Assert.Equal(new[] { "total", "alpha" }, macro.Parameters.Select(parameter => parameter.Name));

            await Setting(server, channel, """{"kind":"field","field":"group","value":"play"}""");

            Assert.True(graphs.IsDirty);
            Assert.Empty(Directory.GetFiles(folder));
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }
}
