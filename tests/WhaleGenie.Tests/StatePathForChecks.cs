using System;
using System.Globalization;
using System.IO;
using System.Runtime.CompilerServices;
using WhaleGenie.Localization;
using WhaleGenie.Mcp;
using WhaleGenie.Models;
using WhaleGenie.Runtime;

namespace WhaleGenie.Tests;

/// <summary>
/// The settings file and the runtime log, pointed at a folder of their own before any test in the
/// assembly starts.
/// </summary>
/// <remarks>
/// A settings change writes the person's <c>settings.json</c> and a failure writes the runtime log —
/// exactly as the real program does. Left where the program keeps them, those writes would change
/// what this machine offers back the next time it starts, and suites running side by side would
/// write the same files. Every test assembly links this file, so the redirect runs before its first
/// check: one file set per process, and a check that is about one of these files sets its own path
/// on top.
/// </remarks>
internal static class StatePathForChecks
{
    [ModuleInitializer]
    internal static void UseOwnFolder()
    {
        var folder = Path.Combine(Path.GetTempPath(), "whalegenie-tests");
        Directory.CreateDirectory(folder);
        var process = Environment.ProcessId.ToString(CultureInfo.InvariantCulture);

        // Package backups and unpacked assets belong to the package path, so a suite that writes
        // throwaway packages would otherwise leave a folder for every test under the person's
        // roaming projects. Point the working root at this run's folder before the first save.
        AppPaths.ProjectsOverride = Path.Combine(folder, "projects-" + process);
        Directory.CreateDirectory(AppPaths.Projects);

        AppSettings.Shared.FilePath = Path.Combine(folder, "checks-settings-" + process + ".json");
        AppDiagnostics.FilePathOverride = Path.Combine(folder, "checks-runtime-" + process + ".log");

        // The audit log takes a line from every tool that changes something or reaches the
        // machine, and both suites call those tools; left where the program keeps it, a run of the
        // checks would write into the log of whoever is using WhaleGenie on this machine.
        McpAudit.Folder = Path.Combine(folder, "checks-mcp-" + process);
    }
}
