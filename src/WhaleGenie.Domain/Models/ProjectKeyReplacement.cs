using System;
using System.Text.Json.Nodes;
using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Models;

/// <summary>
/// One global physical-key replacement kept by a project. The source is one key; the target is a
/// key or a chord. It belongs to the package because the keys it remaps are part of what the
/// project does, not part of one machine's preferences.
/// </summary>
public sealed record ProjectKeyReplacement(string Source, string Target, bool Enabled = true)
{
    /// <summary>The project trigger records this row is written under.</summary>
    public const string Field = "keyReplacements";

    public const string SourceField = "source";

    public const string TargetField = "target";

    public static bool IsValidSource(string? source)
    {
        var text = (source ?? string.Empty).Trim();
        return text.Length > 0 && !text.Contains('+') && KeyNames.ResolveCode(text) is not null;
    }

    public static bool IsValidTarget(string? target)
    {
        var text = (target ?? string.Empty).Trim();
        return text.Length > 0
               && KeyNames.ResolveChordCodes(text, out var unknown) is { Count: > 0 }
               && unknown is null;
    }

    public JsonObject ToJson() => new()
    {
        [SourceField] = Source.Trim(),
        [TargetField] = Target.Trim(),
        [FieldNames.Enabled] = Enabled,
    };

    public static ProjectKeyReplacement FromJson(JsonObject row)
    {
        var source = row[SourceField]?.GetValue<string>() ?? string.Empty;
        var target = row[TargetField]?.GetValue<string>() ?? string.Empty;
        var enabled = row[FieldNames.Enabled]?.GetValue<bool>() ?? true;
        return new ProjectKeyReplacement(source.Trim(), target.Trim(), enabled);
    }
}
