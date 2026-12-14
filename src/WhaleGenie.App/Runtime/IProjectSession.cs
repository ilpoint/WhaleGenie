using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>The project a run reads and writes, kept behind a narrow session seam.</summary>
internal interface IProjectSession
{
    ProjectWorkspace Workspace { get; }
}

internal sealed class ProjectSessionAdapter(ProjectWorkspace workspace) : IProjectSession
{
    public ProjectWorkspace Workspace { get; } = workspace;
}
