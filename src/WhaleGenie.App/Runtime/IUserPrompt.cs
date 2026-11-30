using System.Threading.Tasks;

namespace WhaleGenie.Runtime;

/// <summary>What a prompt answered: one of its buttons and, for a text prompt, the typed text.</summary>
public enum PromptChoice
{
    Primary,
    Secondary,
    Cancel,
}

public readonly record struct PromptResult(PromptChoice Choice, string Text);

/// <summary>
/// A question that can be answered when no editor page is in front. The web prompt overlay
/// implements the normal answer; a native fallback exists for a machine where the overlay cannot
/// be created at all.
/// </summary>
public interface IUserPrompt
{
    bool IsAvailable { get; }

    Task<PromptResult> AskTextAsync(string title, string message, string defaultValue);

    Task<PromptChoice> ChooseAsync(string title, string message, string primaryLabel,
        string? secondaryLabel = null, string? cancelLabel = null, bool defaultPrimary = true,
        string tone = "normal");
}
