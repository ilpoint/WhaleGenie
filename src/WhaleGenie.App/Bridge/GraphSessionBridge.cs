using System;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

/// <summary>
/// The graph document over the thin bridge. It only carries the current graph and a revision; file
/// opening/saving and the run panel stay in their own bridges.
/// </summary>
internal sealed class GraphSessionBridge(GraphDocumentService graphs) : IBridgeHandler
{
    public void Register(BridgeServer server)
    {
        server.Register("graph.snapshot", _ => Task.FromResult<object?>(Snapshot()));
        server.Register("graph.apply", Apply);
        server.Register("graph.open", Open);
        server.Register("graph.save", Save);
    }

    private object Snapshot() => new
    {
        documentId = "graph",
        revision = graphs.Revision,
        graph = graphs.Current.ToJson(),
    };

    private Task<object?> Open(JsonElement parameters)
    {
        graphs.LoadFromFile(Path(parameters));
        return Task.FromResult<object?>(Snapshot());
    }

    private Task<object?> Save(JsonElement parameters)
    {
        graphs.SaveToFile(Path(parameters));
        return Task.FromResult<object?>(new { revision = graphs.Revision });
    }

    private static string Path(JsonElement parameters)
        => parameters.GetProperty("path").GetString()
            ?? throw new BridgeFailureException(BridgeErrors.BadArgument, "path is required");

    private Task<object?> Apply(JsonElement parameters)
    {
        var baseRevision = parameters.GetProperty("baseRevision").GetInt64();
        var graphJson = JsonNode.Parse(parameters.GetProperty("graph").GetRawText()) as JsonObject
            ?? throw new BridgeFailureException(BridgeErrors.BadArgument, "graph must be an object");
        var graph = GraphFile.Read(graphJson);
        var result = graphs.Apply(graph, baseRevision);
        return Task.FromResult<object?>(new
        {
            status = result == GraphApplyResult.Applied ? "applied" : "conflict",
            revision = graphs.Revision,
        });
    }
}
