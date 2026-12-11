using System;
using System.IO;
using System.Linq;
using System.Text.Json.Nodes;
using WhaleGenie.Models;
using WhaleGenie.Storage;

namespace WhaleGenie.Domain.Tests;

/// <summary>
/// A macro document has one body: a graph when it was written from one, and the step list when it
/// is still a tree. Reading a graph document rebuilds the tree the existing runner walks.
/// </summary>
public class MacroGraphPackageTests
{
    [Fact]
    public void A_macro_written_from_a_graph_carries_the_graph_and_reads_back_as_steps()
    {
        var macro = new MacroItem { Name = "graphed" };
        macro.Graph.Entry = "a";
        macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "control.sequence" });

        var json = macro.ToJson();

        Assert.True(json.ContainsKey(GraphFields.Graph));
        Assert.False(json.ContainsKey("steps"));

        var read = MacroItem.FromJson(json);
        Assert.Equal("a", read.Graph.Entry);
        Assert.Equal("control.sequence", Assert.Single(read.Steps).Type);
    }

    [Fact]
    public void A_macro_written_from_steps_carries_the_graph_they_are()
    {
        var macro = new MacroItem { Name = "tree" };
        macro.Steps.Add(new MacroStep { Type = "control.log" });

        var json = macro.ToJson();

        // One macro has one body, and it is a graph: the tree is not written beside it.
        Assert.False(json.ContainsKey("steps"));
        var graph = Assert.IsType<JsonObject>(json[GraphFields.Graph]);
        Assert.Equal("control.log", Assert.Single(GraphFile.Read(graph).Nodes).Type);
        Assert.Equal("control.log", Assert.Single(MacroItem.FromJson(json).Steps).Type);
    }

    [Fact]
    public void A_package_refuses_to_save_a_graph_the_validator_rejects()
    {
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-tests",
            Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);

        try
        {
            var macro = new MacroItem { Name = "bad" };
            macro.Graph.Entry = "a";
            macro.Graph.Nodes.Add(new GraphNode { Id = "a", Type = "does.not.exist" });

            var error = Assert.Throws<InvalidDataException>(() => MacroPackage.Save(
                Path.Combine(folder, "bad.wgmacro"), [macro], new ProjectTriggers(), [],
                "test"));

            Assert.Contains(GraphProblemCode.UnknownAction, error.Message, StringComparison.Ordinal);
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }
}
