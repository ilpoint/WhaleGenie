using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Tests;

public class RunCompletionTests
{
    [Fact]
    public void The_status_is_finished_before_the_window_is_told_the_run_stopped_being_busy()
    {
        var observed = Ui.RunAsync(async () =>
        {
            var step = new MacroStep
            {
                Type = "control.setVariable",
                Parameters =
                [
                    new StepParameter { Name = "name", Kind = ActionParameterKind.Text, Written = Fields.Shape("n") },
                    new StepParameter { Name = "value", Kind = ActionParameterKind.Text, Written = Formula.Number(1) },
                ],
            };
            StepIds.Settle([step]);

            var run = new RunViewModel([step], NullDeviceLayer.Instance);
            RunStatusKind? atBusyOff = null;
            var sawBusy = false;
            run.PropertyChanged += (_, args) =>
            {
                if (args.PropertyName != nameof(RunViewModel.IsBusy))
                {
                    return;
                }

                if (run.IsBusy)
                {
                    sawBusy = true;
                }
                else if (sawBusy)
                {
                    atBusyOff = run.StatusKindValue;
                }
            };

            run.RunCommand.Execute(null);
            while (run.IsBusy)
            {
                await Task.Delay(1);
            }

            return atBusyOff;
        });

        Assert.Equal(RunStatusKind.Done, observed);
    }

    [Fact]
    public void The_finished_event_arrives_after_the_run_has_settled()
    {
        var settled = Ui.RunAsync(async () =>
        {
            var step = new MacroStep
            {
                Type = "control.setVariable",
                Parameters =
                [
                    new StepParameter { Name = "name", Kind = ActionParameterKind.Text, Written = Fields.Shape("n") },
                    new StepParameter { Name = "value", Kind = ActionParameterKind.Text, Written = Formula.Number(1) },
                ],
            };
            StepIds.Settle([step]);

            var run = new RunViewModel([step], NullDeviceLayer.Instance);
            var finished = false;
            run.Finished += () => finished = !run.IsBusy;
            run.RunCommand.Execute(null);
            while (run.IsBusy)
            {
                await Task.Delay(1);
            }

            return finished;
        });

        Assert.True(settled);
    }
}
