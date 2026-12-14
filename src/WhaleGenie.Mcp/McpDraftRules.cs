using System;
using System.Collections.Generic;
using System.Linq;
using WhaleGenie.Models;

namespace WhaleGenie.Mcp;

/// <summary>
/// The pure validation rules of a draft. They take macro and global snapshots, never a draft lock,
/// a project, a file or the clock, so a caller can validate a candidate before touching a session.
/// </summary>
public static class McpDraftRules
{
    public static McpDraftValidation Validate(IReadOnlyList<MacroItem> macros,
        IReadOnlyList<VariableDefinition> globals)
    {
        var blocking = new List<McpProblem>();
        var hints = new List<McpProblem>();
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var macro in macros)
        {
            var name = macro.Name.Trim();
            if (name.Length == 0)
            {
                blocking.Add(new McpProblem(string.Empty, null, "MacroNameMissing",
                    "A macro has no name."));
                continue;
            }

            if (!names.Add(name))
            {
                blocking.Add(new McpProblem(name, null, "MacroNameDuplicate",
                    $"Two macros are named \"{name}\"."));
            }
        }

        foreach (var macro in macros)
        {
            foreach (var fault in MacroCheck.DeclarationFaultProblems(macro.Callable))
            {
                blocking.Add(new McpProblem(macro.Name, null, fault.Code, fault.Message));
            }

            foreach (var warning in MacroCheck.DeclarationWarnings(macro.Callable))
            {
                hints.Add(new McpProblem(macro.Name, null, "DeclarationWarning", warning));
            }

            // The body is a graph, so the graph validator is what says whether it can run: the same
            // rules the editor shows and the run refuses on.
            foreach (var problem in GraphValidator.Validate(macro.Graph))
            {
                var message = problem.EdgeId.Length > 0
                    ? $"{problem.Code} on edge {problem.EdgeId}: {problem.Detail}"
                    : $"{problem.Code}: {problem.Detail}";
                blocking.Add(new McpProblem(macro.Name,
                    problem.NodeId.Length > 0 ? problem.NodeId : null, problem.Code, message));
            }
        }

        return new McpDraftValidation(blocking.Count == 0, blocking, hints);
    }
}
