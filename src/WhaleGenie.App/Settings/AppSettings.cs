using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using WhaleGenie.Core.Devices;
using WhaleGenie.GraphicsCapture;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Settings;

namespace WhaleGenie.Localization;

/// <summary>One settings file as an object: the same choices, handed to whoever reads them.</summary>
public sealed class AppSettings
{
    /// <summary>The file the program reads when nobody hands in an instance.</summary>
    public static AppSettings Shared { get; } = new(Adopt(AppPaths.Settings, AppPaths.Root));

    private readonly SettingsStore _store;

    /// <summary>One file, owned by this instance; a check gives it a file of its own.</summary>
    public AppSettings(string filePath) => _store = new SettingsStore(filePath);

    /// <summary>The file the choices live in; changing it drops the in-memory copy.</summary>
    internal string FilePath
    {
        get => _store.FilePath;
        set => _store.FilePath = value;
    }

    /// <summary>Reads the file again after something outside this class changed it.</summary>
    internal void Forget() => _store.Forget();

    /// <summary>
    /// The oldest a reused picture may be, in milliseconds. A second is already the point where a
    /// macro is reading the screen as it was rather than as it is, which is the trade the setting
    /// exists to make and not one it should be able to make silently for longer.
    /// </summary>
    public const int FrameCacheOldest = 1000;

    /// <summary>
    /// Takes over a file an older build left beside the program. Done once, when this class is first
    /// used: the file is moved rather than copied, so the install folder keeps nothing of the
    /// person's and no second copy can drift away from the one being read.
    /// </summary>
    internal static string Adopt(string wanted, string programFolder)
    {
        var beside = Path.Combine(programFolder, Path.GetFileName(wanted));

        try
        {
            if (File.Exists(wanted) || !File.Exists(beside))
            {
                return wanted;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(wanted)!);
            File.Move(beside, wanted);
            return wanted;
        }
        catch
        {
            // A file that cannot be moved is still readable where it lies: better an old location
            // than silently starting from the defaults and calling the choices lost.
            return File.Exists(beside) ? beside : wanted;
        }
    }

    /// <summary>
    /// The package this copy of the program had open last, so the next start does not begin with an
    /// empty list the person has to fill by hand. A path that no longer exists is still remembered:
    /// the file may be on a drive that is not plugged in, and forgetting it would lose the only
    /// record of where the work was.
    /// </summary>
    public string LastProject() => Read().LastProject;

    /// <summary>Remembers the package that is open now. An empty path forgets it.</summary>
    public void StoreLastProject(string? path) => Write(model => model.LastProject = path ?? string.Empty);

    /// <summary>
    /// Whether a start opens the project that was open last time. A start without one is a start
    /// with nothing open, which is what keeping several projects apart asks for.
    /// </summary>
    public bool LoadLastProjectAtStart() => Read().LoadLastProjectAtStart;

    /// <summary>Stores whether the last project is opened at start.</summary>
    public void StoreLastProjectAtStart(bool load)
        => Write(model => model.LoadLastProjectAtStart = load);

    /// <summary>
    /// Whether a change is written back to the package and an edited macro is committed as it is
    /// edited. On by default, which is what makes leaving the program a quiet act.
    /// </summary>
    public bool LoadAutoSaveProject() => Read().AutoSaveProject;

    /// <summary>Stores whether changes are saved as they happen.</summary>
    public void StoreAutoSaveProject(bool autoSave)
        => Write(model => model.AutoSaveProject = autoSave);

    /// <summary>
    /// Which public macros the editor lists: the machine library, the current project's embedded
    /// shelf, or both. The value is kept as one of three stable words so the page sends no enum.
    /// </summary>
    public string LoadPublicMacroEditorSources()
    {
        var value = Read().PublicMacroEditorSources.Trim().ToLowerInvariant();
        return value is "local" or "project" ? value : "both";
    }

    public void StorePublicMacroEditorSources(string sources)
    {
        var value = sources.Trim().ToLowerInvariant();
        Write(model => model.PublicMacroEditorSources =
            value is "local" or "project" ? value : "both");
    }

    /// <summary>Whether an exported project package carries its embedded public macros.</summary>
    public bool LoadExportEmbeddedLibrary() => Read().ExportEmbeddedLibrary;

    public void StoreExportEmbeddedLibrary(bool include)
        => Write(model => model.ExportEmbeddedLibrary = include);

    /// <summary>Whether imported library entries merge into the project shelf (not the machine one).</summary>
    public bool LoadImportLibraryToProject() => Read().ImportLibraryToProject;

    public void StoreImportLibraryToProject(bool project)
        => Write(model => model.ImportLibraryToProject = project);

    /// <summary>
    /// Whether triggers are already listening when the program starts. Off means the system stays
    /// disabled until it is turned on, which is the quieter thing to do on a shared machine.
    /// </summary>
    public bool LoadSystemAtStart() => Read().SystemAtStart;

    /// <summary>Stores whether the system is enabled at start.</summary>
    public void StoreSystemAtStart(bool enabled)
        => Write(model => model.SystemAtStart = enabled);

    /// <summary>
    /// How many keyboard or mouse events may leave the program in a second, 0 for no limit. The
    /// ceiling exists because a macro that types as fast as the machine allows reads as a machine:
    /// games drop the input and windows miss clicks.
    /// </summary>
    public int LoadInputRate() => Read().InputRate;

    /// <summary>Stores the ceiling on how fast input may leave.</summary>
    public void StoreInputRate(int rate)
        => Write(model => model.InputRate = Math.Clamp(rate, 0, WhaleGenie.Core.Devices.InputLimit.Most));

    /// <summary>
    /// Whether what this program sends counts as its own rather than as the person's. On by default:
    /// a macro that presses a key another macro is bound to must not start it, and a recording must
    /// not take in what a running macro is doing.
    /// </summary>
    public bool LoadIgnoreOwnInput() => Read().IgnoreOwnInput;

    /// <summary>Stores whether the program answers its own input.</summary>
    public void StoreIgnoreOwnInput(bool ignore)
        => Write(model => model.IgnoreOwnInput = ignore);

    /// <summary>
    /// Whether the program's own switch says out loud that it went on or off. On by default: the
    /// hotkey is pressed blind, and nothing else on screen answers at that moment.
    /// </summary>
    public bool LoadSoundSystem() => Read().SoundSystem;

    /// <summary>Stores whether the system switch is heard.</summary>
    public void StoreSoundSystem(bool on) => Write(model => model.SoundSystem = on);

    /// <summary>
    /// Whether arming or disarming one macro is heard. On by default, and a click on the card is the
    /// moment it answers: the dot changes, but the pointer is usually already moving away.
    /// </summary>
    public bool LoadSoundMacro() => Read().SoundMacro;

    /// <summary>Stores whether arming and disarming a macro is heard.</summary>
    public void StoreSoundMacro(bool on) => Write(model => model.SoundMacro = on);

    /// <summary>
    /// How many failure and MCP logs are kept, counted by modification time. A hundred is what a
    /// year of ordinary use leaves behind without filling anything, and it is enough to go back to
    /// the failure that started all this.
    /// </summary>
    public int LoadLogCount() => Math.Clamp(
        Read().LogCount, LogRetention.Fewest, LogRetention.Most);

    /// <summary>Stores how many of those logs are kept.</summary>
    public void StoreLogCount(int count) => Write(model => model.LogCount = Math.Clamp(
        count, LogRetention.Fewest, LogRetention.Most));

    /// <summary>
    /// The hotkey that starts and stops a recording. Ctrl+F10 by default: it is out of the way of the
    /// work being recorded, and a recording that could only be stopped with the mouse is a recording
    /// that keeps writing while the pointer goes looking for the button.
    /// </summary>
    public string LoadRecordStopKey()
    {
        var key = Read().RecordStopKey.Trim();
        return key.Length > 0 ? key : UsualRecordStopKey;
    }

    /// <summary>What a recording is stopped with when nothing else has been chosen.</summary>
    public const string UsualRecordStopKey = "Ctrl+F10";

    /// <summary>Stores that shortcut.</summary>
    public void StoreRecordStopKey(string key) => Write(model => model.RecordStopKey = key.Trim());

    /// <summary>
    /// Whether every start asks Windows for the administrator token. Off by default: a macro tool
    /// that puts a UAC prompt in front of everybody, including the macros that never touch an
    /// elevated window, is a tool people stop starting.
    /// </summary>
    public bool LoadRunAsAdmin() => Read().RunAsAdmin;

    /// <summary>Stores whether a start asks for the administrator token.</summary>
    public void StoreRunAsAdmin(bool run) => Write(model => model.RunAsAdmin = run);

    /// <summary>
    /// Whether the macro list puts enabled macros first. Off keeps the order they were made in.
    /// </summary>
    public bool LoadEnabledFirst() => Read().EnabledFirst;

    /// <summary>Stores whether enabled macros are listed first.</summary>
    public void StoreEnabledFirst(bool first) => Write(model => model.EnabledFirst = first);

    /// <summary>Whether the window frame and controls use the light variant.</summary>
    public bool LoadLightTheme() => Read().LightTheme;

    /// <summary>Stores the chosen theme variant. Failures are ignored on purpose.</summary>
    public void StoreLightTheme(bool light) => Write(model => model.LightTheme = light);

    /// <summary>
    /// The whole theme choice. A file from before custom themes carried only <see cref="Model.LightTheme"/>,
    /// so that flag is the fallback when no mode was written. A file from before this version kept a
    /// dictionary of twenty-two colours; only the accent in it still means anything, so that one entry
    /// is carried over and the rest are dropped rather than left to rot.
    /// </summary>
    public ThemeSelection LoadTheme()
    {
        var model = Read();
        var mode = Enum.TryParse<ThemeMode>(model.Theme, true, out var selected)
            ? selected
            : model.LightTheme ? ThemeMode.Light : ThemeMode.Dark;

        var accent = model.Accent;
        if (string.IsNullOrWhiteSpace(accent)
            && model.CustomThemeColors is { } palette
            && palette.TryGetValue("AppAccent", out var legacy))
        {
            accent = legacy;
        }

        // Only a custom theme has a base of its own; the built-in light and dark choices say theirs
        // in the mode, and reading a stale flag over it would leave "light" painting dark controls.
        var baseLight = mode switch
        {
            ThemeMode.Light => true,
            ThemeMode.Dark => false,
            _ => model.CustomThemeLight,
        };

        return new ThemeSelection(
            mode,
            baseLight,
            string.IsNullOrWhiteSpace(accent) ? null : accent,
            model.Material);
    }

    /// <summary>Stores the whole theme choice; the old flag is kept for older copies of the program.</summary>
    public void StoreTheme(ThemeSelection selection)
        => Write(model =>
        {
            model.Theme = selection.Mode.ToString().ToLowerInvariant();
            model.CustomThemeLight = selection.BaseLight;
            model.Material = selection.Material;
            model.Accent = selection.AccentHex ?? string.Empty;
            model.LightTheme = selection.Mode is ThemeMode.Light;

            // Writing is where the old shape goes away: a dictionary left in the file would read as
            // a palette that was never migrated, and the next start would pick the accent out of it
            // over the one just chosen.
            model.CustomThemeColors = null;
        });

    /// <summary>
    /// Reads the stored language. A machine that has never chosen one follows its Windows display
    /// language: Chinese when that is Chinese, English otherwise.
    /// </summary>
    public Language Load()
        => Enum.TryParse<Language>(Read().Language, out var language)
            ? language
            : ForCulture(CultureInfo.CurrentUICulture);

    /// <summary>The interface language a system language maps to when nothing has been chosen.</summary>
    internal Language ForCulture(CultureInfo culture)
        => culture.TwoLetterISOLanguageName.Equals("zh", StringComparison.OrdinalIgnoreCase)
            ? Language.Chinese
            : Language.English;

    /// <summary>Stores the chosen language. Failures are ignored on purpose.</summary>
    public void Store(Language language) => Write(model => model.Language = language.ToString());

    /// <summary>
    /// Whether the text recognition models are loaded in the background as the program starts. Off
    /// by default: loading them holds memory for the whole run, and a machine that never reads text
    /// should not pay for a machine that does.
    /// </summary>
    public bool LoadPreloadOcr() => Read().PreloadOcr;

    /// <summary>Stores that choice. Failures are ignored on purpose.</summary>
    public void StorePreloadOcr(bool value) => Write(model => model.PreloadOcr = value);

    /// <summary>
    /// The PP-OCR model chosen for text recognition: tiny (the default), small or medium. An
    /// unknown value falls back to tiny, so a hand-edited file cannot leave the reader without a
    /// model.
    /// </summary>
    public string LoadOcrModel()
    {
        var value = Read().OcrModel.Trim().ToLowerInvariant();
        return value is "small" or "medium" ? value : UsualOcrModel;
    }

    /// <summary>What a fresh settings file and an unknown value mean.</summary>
    public const string UsualOcrModel = "tiny";

    /// <summary>Stores the model choice, keeping only the three known names.</summary>
    public void StoreOcrModel(string model)
    {
        var value = model.Trim().ToLowerInvariant();
        Write(write => write.OcrModel = value is "small" or "medium" ? value : UsualOcrModel);
    }

    /// <summary>
    /// Whether the virtual keyboard and mouse are put on the machine as the program starts. Off by
    /// default: a machine that never uses driver-level input should not have virtual devices on it,
    /// and putting them on is a wait only the first driver-level step of a macro would pay for.
    /// </summary>
    public bool LoadDriverAttachAtStart() => Read().DriverAttachAtStart;

    /// <summary>Stores that choice. Failures are ignored on purpose.</summary>
    public void StoreDriverAttachAtStart(bool value)
        => Write(model => model.DriverAttachAtStart = value);

    /// <summary>
    /// The two permissions the MCP flyout last handed out. Remembered so the
    /// block a person copies next time is the one they meant, rather than a bare "read only" again.
    /// </summary>
    public (bool Control, bool Run) LoadMcpGrants()
    {
        var model = Read();
        return (model.McpAllowControl, model.McpAllowRun);
    }

    /// <summary>Stores those two choices. Failures are ignored on purpose.</summary>
    public void StoreMcpGrants(bool control, bool run) => Write(model =>
    {
        model.McpAllowControl = control;
        model.McpAllowRun = run;
    });

    /// <summary>
    /// How this machine reads a picture of a window. Automatic by default, which is the order the
    /// machine has always tried the ways in.
    /// </summary>
    public CaptureWay LoadCaptureWindow()
        => CaptureWayNames.Read(Read().CaptureWindow);

    /// <summary>Stores that choice, as the way is written in a file. Failures are ignored on purpose.</summary>
    public void StoreCaptureWindow(CaptureWay way)
        => Write(model => model.CaptureWindow = CaptureWayNames.Written(way));

    /// <summary>
    /// How this machine reads a picture of the desktop. Automatic by default, which is the order the
    /// machine has always tried the ways in.
    /// </summary>
    public CaptureWay LoadCaptureScreen()
        => CaptureWayNames.Read(Read().CaptureScreen);

    /// <summary>Stores that choice, as the way is written in a file. Failures are ignored on purpose.</summary>
    public void StoreCaptureScreen(CaptureWay way)
        => Write(model => model.CaptureScreen = CaptureWayNames.Written(way));

    /// <summary>
    /// Whether the frame cap follows the display rather than the number beside it. True until
    /// somebody picks a rate of their own: a display cannot draw anything new between two refreshes,
    /// so the rate it runs at is the fastest a macro can usefully look.
    /// </summary>
    public bool LoadFrameRateFollow() => Read().FrameRateFollow;

    public void StoreFrameRateFollow(bool follow)
        => Write(model => model.FrameRateFollow = follow);

    /// <summary>
    /// The most pictures a second a run asks for, when it is not following the display. Zero means
    /// the person never picked one, and the caller falls back to the display's own rate.
    /// </summary>
    public int LoadFrameRate() => Read().FrameRateHertz;

    public void StoreFrameRate(int hertz)
        => Write(model => model.FrameRateHertz = Math.Max(0, hertz));

    /// <summary>Whether a picture already taken may be read again instead of taken again.</summary>
    public bool LoadFrameCache() => Read().FrameCache;

    public void StoreFrameCache(bool cache) => Write(model => model.FrameCache = cache);

    /// <summary>
    /// How long a taken picture stays worth reusing, in milliseconds. A thousand is the ceiling
    /// because past a second the macro is reading the screen as it was rather than as it is.
    /// </summary>
    public int LoadFrameCacheAge() => Read().FrameCacheAgeMs;

    public void StoreFrameCacheAge(int milliseconds)
        => Write(model => model.FrameCacheAgeMs = Math.Clamp(milliseconds, 0, FrameCacheOldest));

    /// <summary>The global key that switches all triggers on or off. Home remains the default.</summary>
    public string LoadSystemHotkey()
        => Read().SystemHotkey.Trim();

    public void StoreSystemHotkey(string value)
        => Write(model => model.SystemHotkey = value.Trim());

    /// <summary>The key that opens the floating macro menu on this machine. Empty means none.</summary>
    public string LoadMenuLauncher() => Read().MenuLauncher.Trim();

    public void StoreMenuLauncher(string value)
        => Write(model => model.MenuLauncher = value.Trim());

    /// <summary>Whether the menu opens only where a program has a menu rule of its own.</summary>
    public bool LoadMenuOnlyInPrograms() => Read().MenuOnlyInPrograms;

    public void StoreMenuOnlyInPrograms(bool only)
        => Write(model => model.MenuOnlyInPrograms = only);

    /// <summary>Whether the menu's pin is remembered between openings.</summary>
    public bool LoadRememberMenuPin() => Read().RememberMenuPin;

    public void StoreRememberMenuPin(bool remember)
        => Write(model => model.RememberMenuPin = remember);

    /// <summary>The remembered pin, meaningful only while <see cref="LoadRememberMenuPin"/> is on.</summary>
    public bool LoadMenuPinned() => Read().MenuPinned;

    public void StoreMenuPinned(bool pinned)
        => Write(model => model.MenuPinned = pinned);

    /// <summary>
    /// The size the main window was last closed at. A missing or invalid size means this machine
    /// has not chosen one yet, so the window keeps the size declared in XAML.
    /// </summary>
    public (double Width, double Height)? LoadMainWindowSize()
    {
        var model = Read();
        return UsableSize(model.MainWindowWidth) && UsableSize(model.MainWindowHeight)
            ? (model.MainWindowWidth, model.MainWindowHeight)
            : null;
    }

    public void StoreMainWindowSize(double width, double height)
    {
        if (!UsableSize(width) || !UsableSize(height))
        {
            return;
        }

        Write(model =>
        {
            model.MainWindowWidth = width;
            model.MainWindowHeight = height;
        });
    }

    public bool LoadMainWindowMaximized() => Read().MainWindowMaximized;

    public void StoreMainWindowMaximized(bool maximized)
        => Write(model => model.MainWindowMaximized = maximized);

    /// <summary>The workbench's last ordinary size, kept apart from the main shell's.</summary>
    public (double Width, double Height)? LoadWorkbenchWindowSize()
    {
        var model = Read();
        return UsableSize(model.WorkbenchWindowWidth) && UsableSize(model.WorkbenchWindowHeight)
            ? (model.WorkbenchWindowWidth, model.WorkbenchWindowHeight)
            : null;
    }

    public void StoreWorkbenchWindowSize(double width, double height)
    {
        if (!UsableSize(width) || !UsableSize(height))
        {
            return;
        }

        Write(model =>
        {
            model.WorkbenchWindowWidth = width;
            model.WorkbenchWindowHeight = height;
        });
    }

    public bool LoadWorkbenchWindowMaximized() => Read().WorkbenchWindowMaximized;

    public void StoreWorkbenchWindowMaximized(bool maximized)
        => Write(model => model.WorkbenchWindowMaximized = maximized);

    private bool UsableSize(double value) => double.IsFinite(value) && value > 0;

    private SettingsModel Read() => _store.Read();

    private void Write(Action<SettingsModel> change) => _store.Write(change);

}
