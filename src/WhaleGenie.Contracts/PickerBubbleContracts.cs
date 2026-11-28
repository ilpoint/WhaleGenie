namespace WhaleGenie.Contracts;

/// <summary>
/// The text a native picker shows in its shared web bubble. Geometry stays in the host: the bubble
/// is a small native window placed near the target, and the page only draws the card.
/// </summary>
[BridgeContract]
public sealed record PickerBubbleState(
    string Title,
    string Detail,
    string Hint);
