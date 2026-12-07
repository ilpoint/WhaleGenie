using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

/// <summary>The graph document route: snapshot, apply and revision conflict over the real pipe.</summary>
public class GraphSessionBridgeTests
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

    [Fact]
    public async Task Snapshot_returns_the_current_graph_and_revision()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(service));

        await server.AcceptAsync("""{"id":1,"method":"graph.snapshot"}""");

        var answer = JsonDocument.Parse(channel.Sent[0]).RootElement;
        Assert.True(answer.GetProperty("ok").GetBoolean());
        Assert.Equal("graph", answer.GetProperty("result").GetProperty("documentId").GetString());
        Assert.Equal(1, answer.GetProperty("result").GetProperty("revision").GetInt64());
        Assert.Equal("a", answer.GetProperty("result").GetProperty("graph").GetProperty("entry").GetString());
    }

    [Fact]
    public async Task Apply_at_the_current_revision_is_applied_and_an_old_one_is_a_conflict()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });
        var server = new BridgeServer();
        var channel = new RecordingChannel();
        server.Attach(channel);
        server.Register(new GraphSessionBridge(service));

        await server.AcceptAsync(
            """{"id":2,"method":"graph.apply","params":{"baseRevision":1,"graph":{"entry":"b","nodes":[],"edges":[]}}}""");
        await server.AcceptAsync(
            """{"id":3,"method":"graph.apply","params":{"baseRevision":1,"graph":{"entry":"c","nodes":[],"edges":[]}}}""");

        var applied = JsonDocument.Parse(channel.Sent[0]).RootElement;
        var conflict = JsonDocument.Parse(channel.Sent[1]).RootElement;
        Assert.Equal("applied", applied.GetProperty("result").GetProperty("status").GetString());
        Assert.Equal("conflict", conflict.GetProperty("result").GetProperty("status").GetString());
        Assert.Equal("b", service.Current.Entry);
    }
}
