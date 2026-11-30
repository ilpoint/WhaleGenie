using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Bridge;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Storage;

namespace WhaleGenie.Tests;

public class RunningStateBridgeTests : IDisposable
{
    private readonly ProjectWorkspace _workspace = new();
    private readonly TriggerRuntime _runtime = new(NullDeviceLayer.Instance, new VariableSession());
    private readonly BridgeServer _server = new();
    private readonly RecordingChannel _channel = new();

    public RunningStateBridgeTests()
    {
        _server.Attach(_channel);
        var dialogs = new DialogBridge();
        _server.Register(dialogs);
        _server.Register(new ProjectBridge(_workspace, _runtime, new SystemState(false),
            new NoFileDialogs(), TestProjectFiles.Service, TestProjectFiles.Transfer, dialogs,
            rememberProject: _ => { }));
    }

    public void Dispose() => _runtime.Dispose();

    [Fact]
    public async Task The_state_reads_the_run_state_the_trigger_service_is_holding()
    {
        var macro = new MacroItem { Name = "运行中的" };
        macro.Steps.Add(new MacroStep
        {
            Type = "control.delay",
            Parameters =
            [
                new StepParameter
                {
                    Name = "ms",
                    Kind = ActionParameterKind.Number,
                    Written = Formula.Number(800),
                },
            ],
        });
        _workspace.AddMacro(macro);
        _runtime.Triggers.IsEnabled = true;

        try
        {
            _runtime.Triggers.RunOnce(macro);
            Assert.True(_runtime.Triggers.IsRunning(macro.Name));

            await _server.AcceptAsync("""{"id":1,"method":"project.state"}""");
            var state = JsonDocument.Parse(_channel.Sent.Last(text => text.Contains("\"id\":1")))
                .RootElement.GetProperty("result");
            var entry = state.GetProperty("macros").EnumerateArray().Single();
            Assert.True(entry.GetProperty("running").GetBoolean());
        }
        finally
        {
            _runtime.Triggers.StopAll();
            _runtime.Triggers.IsEnabled = false;
        }
    }

    private sealed class NoFileDialogs : WhaleGenie.Contracts.IFileDialogs
    {
        public Task<string?> OpenPackageAsync() => Task.FromResult<string?>(null);
        public Task<string?> SavePackageAsync(string suggestedName) => Task.FromResult<string?>(null);
        public Task<string?> OpenImageAsync() => Task.FromResult<string?>(null);
        public Task<string?> SaveImageAsync(string suggestedName) => Task.FromResult<string?>(null);
    }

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
}
