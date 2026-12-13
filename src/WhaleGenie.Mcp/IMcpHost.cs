using System;
using System.IO;
using System.Threading.Tasks;

namespace WhaleGenie.Mcp;

/// <summary>The host surface a run starts and stops an MCP server through.</summary>
public interface IMcpHost : IDisposable, IAsyncDisposable
{
    bool IsRunning { get; }

    void Start(Stream input, Stream output);

    Task StopAsync();

    Task WaitForShutdownAsync();
}
