using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Core.Expressions;
using WhaleGenie.Models;
using WhaleGenie.ViewModels;
using Xunit;

namespace WhaleGenie.Tests;

/// <summary>
/// Which step a run says it is in while it goes through a container's child list. The graph page
/// draws the outline from that answer, so a step the run never names is a node that never lights up.
/// </summary>
public class RunCurrentStepInBranchesTests
{
    [Fact]
    public void A_run_names_the_step_it_is_in_inside_both_branches()
    {
        var (named, rows) = Ui.RunAsync(async () =>
        {
            var steps = new[]
            {
                Branch("if1", Greater(1, 0), "then", "t1"),
                Branch("if2", Greater(1, 2), "else", "e1"),
            };
            StepIds.Settle(steps);
            var viewModel = new RunViewModel(steps, NullDeviceLayer.Instance);
            var named = new List<string>();
            viewModel.CurrentChanged += row =>
            {
                if (row is not null)
                {
                    named.Add(row.Id);
                }
            };

            viewModel.RunCommand.Execute(null);
            for (var waited = 0; waited < 5000 && viewModel.IsBusy; waited += 10)
            {
                await Task.Delay(10);
            }

            return (named, viewModel.Steps.Select(row => row.Id + ":" + row.HasRun).ToList());
        });

        Assert.Equal(["if1:True", "t1:True", "if2:True", "e1:True"], rows);
        Assert.Equal(["if1", "t1", "if2", "e1"], named);
    }

    /// <summary>A comparison the run works out: words would be words, and words are always true.</summary>
    private static ExpressionNode Greater(double left, double right)
        => Formula.Binary(">", Formula.Number(left), Formula.Number(right));

    private static MacroStep Branch(string id, ExpressionNode condition, string list, string childId)
        => new()
        {
            Id = id,
            Type = "control.if",
            Parameters =
            [
                new StepParameter
                {
                    Name = "condition",
                    Kind = ActionParameterKind.Text,
                    Written = condition,
                },
                new StepParameter
                {
                    Name = list,
                    Kind = ActionParameterKind.Steps,
                    Steps = [Delay(childId)],
                },
            ],
        };

    private static MacroStep Delay(string id) => new()
    {
        Id = id,
        Type = "control.delay",
        Parameters =
        [
            new StepParameter
            {
                Name = "ms",
                Kind = ActionParameterKind.Number,
                Written = Formula.Number(10),
            },
        ],
    };
}
