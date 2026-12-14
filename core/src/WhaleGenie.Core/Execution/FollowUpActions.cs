using System;
using System.Threading;
using WhaleGenie.Core.Devices;

namespace WhaleGenie.Core.Execution;

/// <summary>What a recognition step does after it finds something: move, click, drag or scroll.</summary>
internal static class FollowUpActions
{
    /// <summary>Runs the follow-up the step chose at the middle of the match plus its offset.</summary>
    public static void Apply(IRunContext run, ExecutableStep step, int depth,
        ScreenPoint centre, ScreenSize size, string clickedLogKey, CancellationToken token)
    {
        var follow = run.Args(step).Text("followUp").Trim();
        if (follow.Length == 0 || follow == "none")
        {
            return;
        }

        var target = run.Points.Scatter(step, Anchor(run, step, centre, size));
        var device = run.Input(step);
        var button = run.Args(step).Text("mouseButton").Trim();
        if (button.Length == 0)
        {
            button = "left";
        }

        switch (follow)
        {
            case "move":
                device.MoveMouse(target.X, target.Y, run.Pace(run.Args(step).Number("moveDurationMs")));
                run.Log(LogLevel.Info, depth, step.Type, clickedLogKey, target.X, target.Y);
                return;

            case "click":
                if (string.Equals(button, "left", StringComparison.OrdinalIgnoreCase))
                {
                    // The watcher needs the aim as well as the actual input: a run that follows a
                    // click step should show where the click went.
                    run.Reads.ClickAt(step, target);
                }
                else
                {
                    device.Click(button, target.X, target.Y, 1, 0);
                }

                run.Log(LogLevel.Info, depth, step.Type, clickedLogKey, target.X, target.Y);
                return;

            case "doubleClick":
                device.Click(button, target.X, target.Y, 2, 0);
                run.Log(LogLevel.Info, depth, step.Type, clickedLogKey, target.X, target.Y);
                return;

            case "drag":
                {
                    var end = new ScreenPoint(
                        target.X + run.Args(step).Number("dragEndOffsetX"),
                        target.Y + run.Args(step).Number("dragEndOffsetY"));
                    var duration = run.Pace(run.Args(step).Number("dragDurationMs"));
                    device.Drag(button, target.X, target.Y, end.X, end.Y, duration, Math.Max(1, duration / 20));
                    run.Log(LogLevel.Info, depth, step.Type, clickedLogKey, end.X, end.Y);
                    return;
                }

            case "scroll":
                device.Scroll(run.Args(step).Text("scrollDirection").Trim(),
                    run.Args(step).Number("scrollAmount"), target.X, target.Y);
                return;
        }
    }

    /// <summary>The wait budget for a merged recognition action.</summary>
    public static int WaitTimeout(IRunContext run, ExecutableStep step)
    {
        var written = run.Args(step).Number("waitTimeoutMs");
        if (written > 0)
        {
            return written;
        }

        return step.Meta.TimeoutMs > 0 ? step.Meta.TimeoutMs : 30000;
    }

    /// <summary>The anchor inside the match box before the step's offset is added.</summary>
    private static ScreenPoint Anchor(IRunContext run, ExecutableStep step, ScreenPoint centre,
        ScreenSize size)
    {
        var left = centre.X - size.Width / 2;
        var top = centre.Y - size.Height / 2;
        var point = run.Args(step).Text("targetPosition").Trim() switch
        {
            "topLeft" => new ScreenPoint(left, top),
            "topRight" => new ScreenPoint(left + size.Width, top),
            "bottomLeft" => new ScreenPoint(left, top + size.Height),
            "bottomRight" => new ScreenPoint(left + size.Width, top + size.Height),
            _ => centre,
        };
        return new ScreenPoint(
            point.X + run.Args(step).Number("offsetX"),
            point.Y + run.Args(step).Number("offsetY"));
    }
}
