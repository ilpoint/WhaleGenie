using System;
using System.Collections.Generic;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Recording;
using WhaleGenie.GraphicsCapture;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Tests.Support;

namespace WhaleGenie.Tests;

/// <summary>
/// A record handed on by a data edge to a point, a rectangle or a window rule. The gate lets such
/// an edge in, so what is checked here is what the run does with it: the step that receives the
/// value reads its fields when it runs. A record that carries them is acted on with those values;
/// a record that does not fit fails that step with the engine's own refusal and the device is
/// never touched.
/// </summary>
public class GraphRecordEdgeTests
{
    [Fact]
    public async Task A_record_carrying_x_and_y_is_the_point_the_step_reads()
    {
        // window.info hands over the whole window, x and y being the middle of its rectangle.
        var desktop = NewMachine();
        var graph = Chain(Info(), Pixel());
        graph.Edges.Add(Data("d1", "info", "result:window", "pixel", "param:place"));

        var outcome = await Run(graph, desktop.Devices);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal([(250, 400)], desktop.Screen.Pixels);
    }

    [Fact]
    public async Task A_record_without_x_and_y_fails_the_point_step_and_no_pixel_is_read()
    {
        // process.start hands over a program: its id, name, title, handle and how it can be
        // recognised again. It has no x and no y, so it is not a point.
        var desktop = NewMachine();
        desktop.Processes = new StartedPrograms();
        var graph = Chain(Start(), Pixel());
        graph.Edges.Add(Data("d1", "start", "result:program", "pixel", "param:place"));

        var outcome = await Run(graph, desktop.Devices);

        Assert.False(outcome.Run.Succeeded);
        Assert.Equal("Run.BadPoint", outcome.Run.Key);
        Assert.Equal("started", outcome.Run.Detail);
        Assert.Empty(desktop.Screen.Pixels);
    }

    [Fact]
    public async Task A_record_carrying_the_four_sides_is_the_rectangle_the_step_moves_to()
    {
        var desktop = NewMachine();
        var graph = Chain(Info(), Move());
        graph.Edges.Add(Data("d1", "info", "result:window", "move", "param:rect"));

        var outcome = await Run(graph, desktop.Devices);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Equal([(10L, 100, 200, 300, 400)], desktop.Windows.Moves);
    }

    [Fact]
    public async Task A_record_without_the_four_sides_fails_the_rect_step_and_no_window_moves()
    {
        // The point a pixel step read is x, y and the basis they are counted from: a record with
        // no sides, so no rectangle can be made of it.
        var desktop = NewMachine();
        var graph = Chain(Pixel("at", 11, 12), Move());
        graph.Edges.Add(Data("d1", "pixel", "result:screenPoint", "move", "param:rect"));

        var outcome = await Run(graph, desktop.Devices);

        Assert.False(outcome.Run.Succeeded);
        Assert.Equal("Run.BadRegion", outcome.Run.Key);
        Assert.Equal("at", outcome.Run.Detail);
        Assert.Equal([(11, 12)], desktop.Screen.Pixels);
        Assert.Empty(desktop.Windows.Moves);
    }

    [Fact]
    public async Task A_record_carrying_the_field_the_rule_reads_names_the_window_the_step_moves()
    {
        // The window record says what it is, so the step that receives it looks the window up by
        // the title in the record rather than taking whatever is in front.
        var desktop = NewMachine();
        var graph = Chain(Info(), Move(5, 6, 70, 80));
        graph.Edges.Add(Data("d1", "info", "result:window", "move", "param:window"));

        var outcome = await Run(graph, desktop.Devices);

        Assert.True(outcome.Run.Succeeded, outcome.Run.Key + " " + outcome.Run.Detail);
        Assert.Contains(("Game", "Title"), desktop.Windows.Finds);
        Assert.Equal([(10L, 5, 6, 70, 80)], desktop.Windows.Moves);
    }

    [Fact]
    public async Task A_record_without_the_field_the_rule_reads_fails_the_step_and_no_window_moves()
    {
        // A point record says nothing about a window: no title, program, class or handle for the
        // way the rule reads, so there is nothing to look the window up by.
        var desktop = NewMachine();
        var graph = Chain(Pixel("at", 11, 12), Move(5, 6, 70, 80));
        graph.Edges.Add(Data("d1", "pixel", "result:screenPoint", "move", "param:window"));

        var outcome = await Run(graph, desktop.Devices);

        Assert.False(outcome.Run.Succeeded);
        Assert.Equal("Run.WindowRecordField", outcome.Run.Key);
        Assert.Equal("title", outcome.Run.Detail);
        Assert.Empty(desktop.Windows.Moves);
    }

    private static Task<GraphRunOutcome> Run(MacroGraph graph, IDeviceLayer devices)
        => new MacroGraphRunner().RunAsync(graph,
            new MacroRunner(MacroVariables.Seed(), devices: devices));

    /// <summary>
    /// A machine with one window, 300 by 400 at 100,200, whose screen keeps the pixels it was
    /// asked for and whose window device keeps the lookups and the moves it was asked for.
    /// </summary>
    private static Machine NewMachine()
    {
        var screen = new RecordingScreen();
        var windows = new RecordingWindows(new WindowsForChecks()
            .Add(10, "Game", "game", "Game")
            .Place(10, 100, 200, 300, 400));
        return new Machine(new TestDevices(new ChecksDevices { Screen = screen, Windows = windows }),
            screen, windows);
    }

    private sealed record Machine(TestDevices Devices, RecordingScreen Screen, RecordingWindows Windows)
    {
        public IProcessDevice Processes
        {
            set => Devices.Processes = value;
        }
    }

    private static GraphNode Info() => new()
    {
        Id = "info",
        Type = "window.info",
        Parameters = new JsonObject
        {
            ["returns"] = new JsonArray
            {
                new JsonObject { [FieldNames.Key] = "window", [FieldNames.Name] = "found" },
            },
        },
    };

    private static GraphNode Pixel(string? named = null, int? x = null, int? y = null) => new()
    {
        Id = "pixel",
        Type = "vision.getPixel",
        Parameters = new JsonObject
        {
            ["anchorMode"] = "screen",
            ["x"] = x ?? 0,
            ["y"] = y ?? 0,
            ["returns"] = new JsonArray
            {
                new JsonObject { [FieldNames.Key] = "screenPoint", [FieldNames.Name] = named ?? "at" },
            },
        },
    };

    private static GraphNode Start() => new()
    {
        Id = "start",
        Type = "process.start",
        Parameters = new JsonObject
        {
            ["programFile"] = "game.exe",
            ["hidden"] = false,
            ["runAsAdmin"] = false,
            ["returns"] = new JsonArray
            {
                new JsonObject { [FieldNames.Key] = "program", [FieldNames.Name] = "started" },
            },
        },
    };

    private static GraphNode Move(int? x = null, int? y = null, int? width = null, int? height = null)
    {
        var parameters = new JsonObject();
        if (x is { } left)
        {
            parameters["x"] = left;
        }

        if (y is { } top)
        {
            parameters["y"] = top;
        }

        if (width is { } wide)
        {
            parameters["width"] = wide;
        }

        if (height is { } high)
        {
            parameters["height"] = high;
        }

        return new GraphNode { Id = "move", Type = "window.move", Parameters = parameters };
    }

    private static MacroGraph Chain(params GraphNode[] nodes)
    {
        var graph = new MacroGraph { Entry = nodes[0].Id };
        foreach (var node in nodes)
        {
            graph.Nodes.Add(node);
        }

        for (var index = 1; index < nodes.Length; index++)
        {
            graph.Edges.Add(Exec("e" + index, nodes[index - 1].Id, nodes[index].Id));
        }

        return graph;
    }

    private static GraphEdge Exec(string id, string from, string to)
        => new()
        {
            Id = id,
            From = new GraphPortRef { Node = from, Port = GraphFields.ExecOut },
            To = new GraphPortRef { Node = to, Port = GraphFields.ExecIn },
        };

    private static GraphEdge Data(string id, string from, string fromPort, string to, string toPort)
        => new()
        {
            Id = id,
            Kind = GraphFields.Data,
            From = new GraphPortRef { Node = from, Port = fromPort },
            To = new GraphPortRef { Node = to, Port = toPort },
        };

    /// <summary>The device layer the checks share, with the programs a check starts to hand in.</summary>
    private sealed class TestDevices(IDeviceLayer inner) : IDeviceLayer
    {
        public IProcessDevice Processes { get; set; } = inner.Processes;

        public IWindowDevice Windows => inner.Windows;

        public IInputHook Hook => inner.Hook;

        public IInputRecorder CreateRecorder() => inner.CreateRecorder();

        public IWindowEvents WindowEvents => inner.WindowEvents;

        public IGamepadReading GamepadReading => inner.GamepadReading;

        public IDriverInput Driver => inner.Driver;

        public IInputDevice Input => inner.Input;

        public IInputRouter Inputs => inner.Inputs;

        public IGamepadDevice Gamepad => inner.Gamepad;

        public ICaptureChoice Capture => inner.Capture;

        public FrameShelf Frames => inner.Frames;

        public IScreenDevice Screen => inner.Screen;

        public IVisionDevice Vision => inner.Vision;

        public IDetectorDevice Detector => inner.Detector;

        public IOcrDevice Ocr => inner.Ocr;

        public IUiDevice Ui => inner.Ui;

        public IFileDevice Files => inner.Files;

        public IClipboardDevice Clipboard => inner.Clipboard;

        public IScriptDevice Scripts => inner.Scripts;

        public ISystemDevice System => inner.System;

        public IBrowserDevice Browser => inner.Browser;
    }

    /// <summary>
    /// A black screen that keeps every pixel it was asked for, so a step that read one can be told
    /// from a step that did not.
    /// </summary>
    private sealed class RecordingScreen : IScreenDevice
    {
        public List<(int X, int Y)> Pixels { get; } = [];

        public ScreenLayout Desktop { get; } = new(new ScreenRect(0, 0, 1920, 1080),
            [new ScreenDisplay(new ScreenRect(0, 0, 1920, 1080), true)]);

        public ScreenPoint Cursor => new(0, 0);

        public int RefreshMilliseconds => 1;

        public PixelColor PixelAt(int x, int y)
        {
            Pixels.Add((x, y));
            return new PixelColor(0, 0, 0);
        }

        public ImageFrame Capture(int x, int y, int width, int height)
            => new(width, height, new byte[width * height * 4]);

        public ScreenShot Capture(ScreenCaptureRequest request)
            => new(new ImageFrame(request.Width, request.Height,
                    new byte[request.Width * request.Height * 4]),
                new ScreenPoint(request.X, request.Y), request.Method);
    }

    /// <summary>A window device that keeps the lookups and the moves it was asked for.</summary>
    private sealed class RecordingWindows(IWindowDevice inner) : IWindowDevice
    {
        public List<(string Value, string Match)> Finds { get; } = [];

        public List<(long Handle, int X, int Y, int Width, int Height)> Moves { get; } = [];

        public IReadOnlyList<WindowInfo> List() => inner.List();

        public IReadOnlyList<WindowInfo> Filter(string value, WindowMatch match, string compare,
            bool everyWhenEmpty = false, TextCompareOptions options = default)
            => inner.Filter(value, match, compare, everyWhenEmpty, options);

        public WindowInfo? Find(string value, WindowMatch match, string compare,
            TextCompareOptions options = default)
        {
            Finds.Add((value, match.ToString()));
            return inner.Find(value, match, compare, options);
        }

        public string ProcessOf(long handle) => inner.ProcessOf(handle);

        public int ProcessIdOf(long handle) => inner.ProcessIdOf(handle);

        public string ClassOf(long handle) => inner.ClassOf(handle);

        public bool Activate(long handle) => inner.Activate(handle);

        public bool Minimize(long handle) => inner.Minimize(handle);

        public bool Maximize(long handle) => inner.Maximize(handle);

        public bool Restore(long handle) => inner.Restore(handle);

        public bool Close(long handle) => inner.Close(handle);

        public bool Move(long handle, int x, int y, int width, int height)
        {
            Moves.Add((handle, x, y, width, height));
            return inner.Move(handle, x, y, width, height);
        }

        public ScreenPoint ClientOrigin(long handle) => inner.ClientOrigin(handle);

        public ScreenSize ClientSize(long handle) => inner.ClientSize(handle);
    }

    /// <summary>
    /// A machine that starts a program and says it is running: what it knows about one is nothing,
    /// which is what a program that has not opened a window yet looks like.
    /// </summary>
    private sealed class StartedPrograms : IProcessDevice
    {
        public int Start(StartRequest request) => 42;

        public IReadOnlyList<int> Find(string value, string compare = TextCompare.Exactly,
            TextCompareOptions options = default) => [];

        public IReadOnlyList<string> List() => [];

        public bool HasExited(int id) => false;

        public int? ExitCode(int id) => null;

        public bool StopById(int id, bool force) => false;

        public CommandResult Run(CommandRequest request) => throw new NotSupportedException();

        public ProcessDetails? Details(int id) => null;
    }
}
