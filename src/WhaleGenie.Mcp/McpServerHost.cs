using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using ModelContextProtocol.Server;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

/// <summary>
/// The MCP server, speaking over the two streams it is handed: standard input and output when the
/// program is started by a client, a loopback pair of in-memory pipes in a check. There is no port
/// and no listener — a client owns the pipe, launches this program, and closes the pipe to end it.
/// That is what keeps a local helper local: nothing starts listening unless somebody asked.
/// </summary>
public sealed class McpServerHost : IAsyncDisposable, IDisposable, IMcpHost
{
    private readonly IReadOnlyList<Assembly> _assemblies;
    private readonly IServiceProvider _services;
    private readonly bool _ownsServices;
    private IHost? _host;
    private Task? _session;

    /// <summary>
    /// A server over the run's own container, so a tool and the window share one draft store rather
    /// than one each. The tools are found by scanning <paramref name="assemblies"/> for methods
    /// marked as tools, and built from the container: the project editing tools live with this
    /// server, while the ones that touch the machine, run a macro or read a run log belong to the
    /// interface project, and neither has to be listed here. A list of owners was a second place to
    /// register a tool, and the one that was forgotten went missing without a word.
    /// </summary>
    public McpServerHost(IServiceProvider services, IReadOnlyList<Assembly> assemblies,
        bool ownsServices = false)
    {
        _services = services;
        _assemblies = assemblies;
        _ownsServices = ownsServices;
    }

    public bool IsRunning => _host is not null;

    /// <summary>
    /// Starts speaking over <paramref name="input"/> and <paramref name="output"/>. A one-session
    /// server runs for as long as the session does, so starting it cannot be awaited: the caller has
    /// a client to create, and the client would be waiting for a server that is waiting for it to
    /// say something. This hands back as soon as the graph is built and the session is under way.
    /// </summary>
    public void Start(Stream input, Stream output)
    {
        if (_host is not null)
        {
            return;
        }

        var host = Build(input, output);
        _host = host;
        _session = host.StartAsync();
    }

    /// <summary>
    /// Completes when the client closed its end of the pipe or the server was asked to stop — the
    /// one signal a stdio server has that nobody is listening any more. A server that failed to
    /// start says so here rather than at the moment it was handed the streams.
    /// </summary>
    public async Task WaitForShutdownAsync()
    {
        if (_session is { } session)
        {
            await session.ConfigureAwait(false);
        }

        if (_host is { } host)
        {
            await host.WaitForShutdownAsync().ConfigureAwait(false);
        }
    }

    public async Task StopAsync()
    {
        if (_host is not { } host)
        {
            return;
        }

        _host = null;
        await StopHostAsync(host).ConfigureAwait(false);

        // The session task ends with the host; observing it here keeps a stopped server from
        // surfacing as an unobserved task exception later.
        if (_session is { } session)
        {
            _session = null;
            try
            {
                await session.ConfigureAwait(false);
            }
            catch
            {
                // A session that ended because it was stopped has nothing to report.
            }
        }
    }

    /// <summary>
    /// Stops the server without awaiting. The container disposes what it built synchronously, and a
    /// singleton that answered only <see cref="IAsyncDisposable"/> would make that throw — and the
    /// throw would cut the exit short before Program takes the virtual keyboard and mouse off the
    /// machine, which is what leaves the pointer stuttering.
    /// </summary>
    public void Dispose()
    {
        StopAsync().GetAwaiter().GetResult();
        if (_ownsServices && _services is IDisposable services)
        {
            services.Dispose();
        }
    }

    public async ValueTask DisposeAsync()
    {
        await StopAsync();
        if (_ownsServices && _services is IDisposable services)
        {
            services.Dispose();
        }
    }

    private static async Task StopHostAsync(IHost host)
    {
        // A client that went quiet still holds the pipe open. Two seconds lets the session finish
        // what it was doing; the process must not stay alive because somebody's editor crashed.
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
        try
        {
            await host.StopAsync(timeout.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
            // The streams and the session are disposed below either way.
        }
        catch
        {
            // A stop that failed still has to release the session; the process is leaving.
        }

        try
        {
            host.Dispose();
        }
        catch
        {
            // Nothing else can be done with a host that failed to release its own session.
        }
    }

    /// <summary>
    /// Every tool this server offers, each wrapped so a wrongly shaped argument is answered with a
    /// coded refusal instead of the runtime's message about the call failing, and so the line its
    /// declaration asks for is written after the call. The tool classes are the ones in the scanned
    /// assemblies that have a marked method, so writing the method is the whole of adding a tool.
    /// </summary>
    internal IReadOnlyList<McpServerTool> Tools()
    {
        var tools = new List<McpServerTool>();
        foreach (var (type, methods) in ToolClasses())
        {
            // One instance per class: a tool that holds state is the same object for every method
            // it offers, which is what keeps the run tools' one-run-at-a-time rule meaningful.
            // What the container holds is preferred, so a tool and the window share what the
            // registration gave them; a class that was registered for its dependencies rather than
            // itself is built from them.
            var owner = _services.GetService(type)
                ?? ActivatorUtilities.CreateInstance(_services, type);

            foreach (var method in methods)
            {
                tools.Add(new McpAuditedTool(
                    new McpTolerantTool(McpServerTool.Create(method, owner, null)),
                    McpToolDeclaration.Of(method)));
            }
        }

        return tools;
    }

    /// <summary>The scanned assemblies' tool classes, each with the methods that make it one.</summary>
    private IEnumerable<(Type Type, IReadOnlyList<MethodInfo> Methods)> ToolClasses()
        => _assemblies
            .SelectMany(assembly => assembly.GetTypes())
            .Select(type => (Type: type, Methods: ToolMethods(type)))
            .Where(entry => entry.Methods.Count > 0)
            .OrderBy(entry => entry.Type.FullName, StringComparer.Ordinal);

    private static IReadOnlyList<MethodInfo> ToolMethods(Type type)
        => type.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .Where(method => method.GetCustomAttribute<McpServerToolAttribute>() is not null)
            .OrderBy(method => method.MetadataToken)
            .ToList();

    private IHost Build(Stream input, Stream output)
    {
        // The draft store and the bridge to the project belong to the run rather than to this
        // server: a tool and the window have to see the same drafts, and the project is one object.
        var drafts = _services.GetRequiredService<McpDraftStore>();
        var live = _services.GetRequiredService<IProjectGateway>();

        // A plain builder, not the console one: this host must not install a console lifetime that
        // handles Ctrl+C and ends the process, because it is not the process — the window or the
        // command line that owns these streams is. It also must not print: on these streams stdout
        // is the protocol, and a log line there reads as a malformed message.
        var builder = new HostBuilder();
        builder.ConfigureServices((_, services) =>
        {
            services.Configure<HostOptions>(options =>
                options.ShutdownTimeout = TimeSpan.FromSeconds(2));
            services.AddSingleton(drafts);
            services.AddSingleton(live);
            services.AddLogging(logging => logging.ClearProviders());
            services
                .AddMcpServer(options => options.ServerInstructions = McpPrompts.ServerInstructions)
                .WithStreamServerTransport(input, output)
                .WithTools(Tools())
                .WithResources<McpResources>()
                .WithPrompts<McpPrompts>();
        });

        return builder.Build();
    }
}
