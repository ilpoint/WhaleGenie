using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using CommunityToolkit.Mvvm.ComponentModel;
using WhaleGenie.Core.Devices;
using WhaleGenie.GraphicsCapture;
using WhaleGenie.Localization;
using WhaleGenie.Models;
using WhaleGenie.Runtime;
using WhaleGenie.Storage;


namespace WhaleGenie.ViewModels;

// What each setting does when it changes, including the ones that need the program restarted.
public partial class SettingsViewModel
{
    /// <summary>The line above the button that restarts the program with that token.</summary>
    public string AdminStatus
        => Strings.Get(IsElevated ? "Settings.AdminYes" : "Settings.AdminNo");

    partial void OnSelectedLanguageChanged(LanguageOption value)
        => Strings.Current.Language = value.Language;

    /// <summary>Stores whether a start opens the project that was open last time.</summary>
    partial void OnLoadLastProjectAtStartChanged(bool value)
    {
        if (value != _settings.LoadLastProjectAtStart())
        {
            _settings.StoreLastProjectAtStart(value);
        }
    }

    /// <summary>Stores whether changes are saved as they happen.</summary>
    partial void OnAutoSaveProjectChanged(bool value)
    {
        if (value != _settings.LoadAutoSaveProject())
        {
            _settings.StoreAutoSaveProject(value);
        }
    }

    partial void OnPublicMacroEditorSourcesChanged(string value)
    {
        if (!string.Equals(value, _settings.LoadPublicMacroEditorSources(),
                StringComparison.OrdinalIgnoreCase))
        {
            _settings.StorePublicMacroEditorSources(value);
        }
    }

    partial void OnExportEmbeddedLibraryChanged(bool value)
    {
        if (value != _settings.LoadExportEmbeddedLibrary())
        {
            _settings.StoreExportEmbeddedLibrary(value);
        }
    }

    partial void OnImportLibraryToProjectChanged(bool value)
    {
        if (value != _settings.LoadImportLibraryToProject())
        {
            _settings.StoreImportLibraryToProject(value);
        }
    }

    /// <summary>Stores whether triggers listen as soon as the program starts.</summary>
    partial void OnSystemAtStartChanged(bool value)
    {
        if (value != _settings.LoadSystemAtStart())
        {
            _settings.StoreSystemAtStart(value);
        }
    }

    /// <summary>Stores whether enabled macros are listed first.</summary>
    partial void OnEnabledFirstChanged(bool value)
    {
        if (value != _settings.LoadEnabledFirst())
        {
            _settings.StoreEnabledFirst(value);
        }
    }

    /// <summary>
    /// Tells the engine first: the hook asks this on every key press, so a switch that only saved the
    /// answer would seem to do nothing until the next start.
    /// </summary>
    partial void OnIgnoreOwnInputChanged(bool value)
    {
        WhaleGenieInputGate.IgnoreOwnInput = value;
        if (value != _settings.LoadIgnoreOwnInput())
        {
            _settings.StoreIgnoreOwnInput(value);
        }
    }

    /// <summary>Stores whether the system switch is heard.</summary>
    partial void OnSoundSystemChanged(bool value)
    {
        if (value != _settings.LoadSoundSystem())
        {
            _settings.StoreSoundSystem(value);
        }
    }

    /// <summary>Stores whether arming and disarming a macro is heard.</summary>
    partial void OnSoundMacroChanged(bool value)
    {
        if (value != _settings.LoadSoundMacro())
        {
            _settings.StoreSoundMacro(value);
        }
    }

    /// <summary>The same, for the choice that holds the text recognition models in memory.</summary>
    partial void OnPreloadOcrChanged(bool value)
    {
        if (value != _settings.LoadPreloadOcr())
        {
            _settings.StorePreloadOcr(value);
        }
    }

    /// <summary>
    /// Stores the OCR model and tells the shared device layer which one to load next. The reader
    /// may already have loaded a model, in which case this takes effect the next time the layer is
    /// made; the settings hint says so.
    /// </summary>
    partial void OnOcrModelChanged(string value)
    {
        var model = value is "small" or "medium" ? value : AppSettings.UsualOcrModel;
        if (model != value)
        {
            OcrModel = model;
            return;
        }

        if (model != _settings.LoadOcrModel())
        {
            _settings.StoreOcrModel(model);
        }

        SharedDevices.ConfigureOcrModel(model);
    }

    /// <summary>
    /// The same, for the choice that puts the virtual keyboard and mouse on the machine at startup.
    /// The engine hears about it when the program starts, which is also when it acts on it.
    /// </summary>
    partial void OnAttachDriverAtStartChanged(bool value)
    {
        if (value != _settings.LoadDriverAttachAtStart())
        {
            _settings.StoreDriverAttachAtStart(value);
        }
    }

    /// <summary>
    /// Gives the engine the new way, but only when it really changed: opening the window reads what
    /// the engine is using into this property, and that must not count as the user asking for
    /// something.
    /// </summary>
    partial void OnSelectedWindowWayChanged(CaptureOption value)
    {
        if (value.Way != CaptureChoice.Current.Window)
        {
            CaptureSetup.StoreWindow(_settings, value.Way);
        }
    }

    /// <summary>The same for the way the desktop is read.</summary>
    partial void OnSelectedScreenWayChanged(CaptureOption value)
    {
        if (value.Way != CaptureChoice.Current.Screen)
        {
            CaptureSetup.StoreScreen(_settings, value.Way);
        }
    }
}
