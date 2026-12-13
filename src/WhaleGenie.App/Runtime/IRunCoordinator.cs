using WhaleGenie.Models;

namespace WhaleGenie.Runtime;

/// <summary>The run control surface the page and the trigger host use to start and stop macros.</summary>
internal interface IRunCoordinator
{
    bool IsRunning(string macroName);

    void Stop(string macroName);

    void StopAll();

    void Rearm(string macroName);

    void RunOnce(MacroItem macro);
}
