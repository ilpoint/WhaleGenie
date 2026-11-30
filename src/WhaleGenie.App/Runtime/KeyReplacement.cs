using System;
using System.Collections.Generic;
using WhaleGenie.Core.Devices;
using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>
/// The enabled project replacements as one immutable lookup. Invalid rows stay in the project so
/// the person can fix them; the hook only sees rows it can actually carry out.
/// </summary>
public sealed class KeyReplacementPlan
{
    public static KeyReplacementPlan Empty { get; } = new([]);

    private readonly Dictionary<string, ProjectKeyReplacement> _bySource;

    private KeyReplacementPlan(IReadOnlyList<ProjectKeyReplacement> replacements)
    {
        _bySource = new Dictionary<string, ProjectKeyReplacement>(StringComparer.OrdinalIgnoreCase);
        foreach (var replacement in replacements)
        {
            if (!replacement.Enabled
                || !ProjectKeyReplacement.IsValidSource(replacement.Source)
                || !ProjectKeyReplacement.IsValidTarget(replacement.Target))
            {
                continue;
            }

            var source = CanonicalSource(replacement.Source);
            if (source.Length > 0)
            {
                _bySource[source] = replacement;
            }
        }
    }

    public int Count => _bySource.Count;

    public static KeyReplacementPlan From(IEnumerable<ProjectKeyReplacement>? replacements)
        => new([.. replacements ?? []]);

    public ProjectKeyReplacement? Match(string? source)
    {
        if ((source ?? string.Empty).Trim() is not { Length: > 0 } key)
        {
            return null;
        }

        return _bySource.TryGetValue(key, out var replacement) ? replacement : null;
    }

    /// <summary>Handles both names a key can arrive under, such as NumPad7 and Home.</summary>
    public ProjectKeyReplacement? Match(HookKey key)
    {
        var name = KeyNames.Name(key, sided: true);
        if (Match(name) is { } replacement)
        {
            return replacement;
        }

        foreach (var alias in KeyNames.AlsoSeenAs(KeyNames.Code(key)))
        {
            if (Match(alias) is { } aliased)
            {
                return aliased;
            }
        }

        return null;
    }

    private static string CanonicalSource(string source)
    {
        var code = KeyNames.ResolveCode(source);
        return code is { } value ? KeyNames.Name(value, sided: true) : source.Trim();
    }
}
