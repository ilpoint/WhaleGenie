using System;
using System.Threading.Tasks;
using Avalonia.Threading;
using WhaleGenie.Core.Execution;
using WhaleGenie.Localization;
using WhaleGenie.ViewModels;

namespace WhaleGenie.Runtime;

/// <summary>
/// The questions a triggered run asks when nobody is watching a run window. They travel through
/// the web prompt overlay rather than a native dialog; the overlay is part of the same page
/// bundle as the shell and carries the same tokens and word table.
/// </summary>
/// <remarks>
/// An answer of "stop" or "cancel" is what a closed prompt or an unavailable overlay gives: it is
/// the one answer that cannot make things worse on its own. The debugger keeps its questions
/// inside the run window.
/// </remarks>
public sealed class RunQuestionHost(IUserPrompt prompts) : IRunQuestionHost
{
    public Task<StepErrorChoice> AskAboutFailedStep(string step, string reason, string detail,
        string comment)
        => OnUi(async () =>
        {
            var choice = await prompts.ChooseAsync(Strings.Get("Run.AskTitle"),
                FailedStepPrompt.Question(step, reason, detail, comment),
                Strings.Get("Run.AskRetry"), Strings.Get("Run.AskSkip"), Strings.Get("Run.AskStop"));
            return choice switch
            {
                PromptChoice.Primary => StepErrorChoice.Retry,
                PromptChoice.Secondary => StepErrorChoice.Skip,
                _ => StepErrorChoice.Stop,
            };
        });

    public Task<AskAnswer> AskUser(AskQuestion question)
        => OnUi(async () =>
        {
            if (question.Kind is AskKind.Text)
            {
                var answer = await prompts.AskTextAsync(Strings.Get("Main.Title"),
                    question.Message, question.Default);
                return answer.Choice is PromptChoice.Primary
                    ? new AskAnswer(true, answer.Text)
                    : AskAnswer.Cancel;
            }

            var choice = await prompts.ChooseAsync(Strings.Get("Main.Title"),
                question.Message, Strings.Get("Run.AnswerOk"), null,
                Strings.Get("Run.AnswerCancel"));
            return choice is PromptChoice.Primary
                ? new AskAnswer(true, string.Empty)
                : AskAnswer.Cancel;
        });

    public Task<bool> ConfirmIrreversibleStep(ExecutableStep step)
        => OnUi(async () => await prompts.ChooseAsync(Strings.Get("Run.CannotBeUndoneTitle"),
            IrreversiblePrompt.Question(step.Type, step.Meta.Comment),
            Strings.Get("Common.Ok"), null, Strings.Get("Common.Cancel"), true, "danger")
            is PromptChoice.Primary);

    /// <summary>The engine asks on its own thread; the web overlay belongs on the interface thread.</summary>
    private static Task<T> OnUi<T>(Func<Task<T>> ask) => Dispatcher.UIThread.InvokeAsync(ask);
}
