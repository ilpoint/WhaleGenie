using System;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using WhaleGenie.Contracts;
using WhaleGenie.Localization;
using WhaleGenie.Models;

namespace WhaleGenie.Bridge;

// The key-replacement rows of a project: add, edit, enable and remove, all beside the project file.
public sealed partial class ProjectBridge
{
    private Task<object?> AddReplacement(JsonElement parameters)
    {
        _workspace.Triggers.KeyReplacements.Add(new ProjectKeyReplacement(
            string.Empty, string.Empty));
        return Task.FromResult<object?>(State());
    }

    private Task<object?> RemoveReplacement(JsonElement parameters)
    {
        var index = parameters.TryGetProperty("index", out var named) && named.TryGetInt32(out var at)
            ? at
            : -1;
        if (index < 0 || index >= _workspace.Triggers.KeyReplacements.Count)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Replacements.Missing"));
        }

        _workspace.Triggers.KeyReplacements.RemoveAt(index);
        return Task.FromResult<object?>(State());
    }

    private Task<object?> UpdateReplacement(JsonElement parameters)
    {
        var rows = _workspace.Triggers.KeyReplacements;
        var index = parameters.TryGetProperty("index", out var named) && named.TryGetInt32(out var at)
            ? at
            : -1;
        if (index < 0 || index >= rows.Count)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Replacements.Missing"));
        }

        var current = rows[index];
        var source = parameters.TryGetProperty("source", out var sourceNode)
            && sourceNode.ValueKind == JsonValueKind.String
                ? sourceNode.GetString()!.Trim()
                : current.Source;
        var target = parameters.TryGetProperty("target", out var targetNode)
            && targetNode.ValueKind == JsonValueKind.String
                ? targetNode.GetString()!.Trim()
                : current.Target;

        if (source.Length > 0 && !ProjectKeyReplacement.IsValidSource(source))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Replacements.BadSource"));
        }

        if (target.Length > 0 && !ProjectKeyReplacement.IsValidTarget(target))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Replacements.BadTarget"));
        }

        if (source.Length > 0 && rows.Where((row, at) => at != index).Any(row =>
                string.Equals(row.Source.Trim(), source, StringComparison.OrdinalIgnoreCase)))
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Replacements.Duplicate"));
        }

        rows[index] = current with { Source = source, Target = target };
        return Task.FromResult<object?>(State());
    }

    private Task<object?> EnableReplacement(JsonElement parameters)
    {
        var rows = _workspace.Triggers.KeyReplacements;
        var index = parameters.TryGetProperty("index", out var named) && named.TryGetInt32(out var at)
            ? at
            : -1;
        if (index < 0 || index >= rows.Count)
        {
            throw new BridgeFailureException(BridgeErrors.BadArgument,
                Strings.Get("Replacements.Missing"));
        }

        var enabled = parameters.TryGetProperty("enabled", out var value)
            && value.ValueKind is JsonValueKind.True or JsonValueKind.False
            && value.GetBoolean();
        rows[index] = rows[index] with { Enabled = enabled };
        return Task.FromResult<object?>(State());
    }

}
