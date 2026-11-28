namespace WhaleGenie.ViewModels;

/// <summary>
/// Outcome of a confirmation question. Cancel comes first so that closing without an answer
/// falls back to the safe choice.
/// </summary>
public enum ConfirmChoice
{
    Cancel,
    Primary,
    Secondary,
}
