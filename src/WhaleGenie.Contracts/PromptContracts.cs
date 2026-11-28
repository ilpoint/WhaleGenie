namespace WhaleGenie.Contracts;

/// <summary>
/// One question the program asks a page that can be shown without the main shell: a text answer
/// or a choice with one to three buttons. The page reports back an answer and, for a text
/// question, the text as typed.
/// </summary>
[BridgeContract]
public sealed record PromptRequest(
    int RequestId,
    string Kind,
    string Title,
    string Message,
    string Value,
    string PrimaryLabel,
    string? SecondaryLabel,
    string? CancelLabel,
    bool DefaultPrimary,
    string Tone);
