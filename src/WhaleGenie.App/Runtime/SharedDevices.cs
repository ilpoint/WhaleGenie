using System;
using System.Threading;
using System.Threading.Tasks;
using WhaleGenie.Core.Devices;
using WhaleGenie.Localization;
using WhaleGenie.Platform.Windows;
using WhaleGenie.Settings;

namespace WhaleGenie.Runtime;

/// <summary>
/// The one device layer this program uses. Every device in a layer is made the first time it is
/// asked for, and the ones that cost something — the text recognition models, the graphics device
/// behind a window capture — keep that cost until the layer is let go. A layer per window would pay
/// it again for each window and throw it away when that window closed, so the program holds one and
/// hands it to the editor, to the runs a trigger starts, and to the trials in a dialog. The windows
/// do not release what they were handed; the program releases it as it exits.
/// </summary>
public static class SharedDevices
{
    private static WindowsDeviceLayer? _layer;

    /// <summary>The layer every window, trial and trigger run in this program shares.</summary>
    public static IDeviceLayer Current => Layer;

    /// <summary>
    /// Loads the text recognition models, which is what 「预加载文字识别」 asks for: the first text
    /// step of a run otherwise waits for them. Called on the thread that does the loading rather
    /// than on the interface thread, because it takes a moment.
    /// </summary>
    public static void WarmUpOcr()
    {
        if (Layer.Ocr is PaddleOcrDevice reader)
        {
            reader.WarmUp();
        }
    }

    /// <summary>
    /// Tells the shared layer which PP-OCR model to load. It reaches the reader only before that
    /// reader has loaded; a running reader keeps its model until the layer is made again.
    /// </summary>
    public static void ConfigureOcrModel(string model)
    {
        if (_layer is not null)
        {
            _layer.OcrModel = PaddleOcrModelChoice.Normalize(model);
        }
    }

    /// <summary>Whether one of the optional OCR model packages is already installed.</summary>
    public static bool IsOcrModelInstalled(string model) => OcrModelPackages.IsInstalled(model);

    /// <summary>Downloads an optional OCR model package from the official NuGet feed.</summary>
    public static Task DownloadOcrModel(string model, Action<string>? progress,
        CancellationToken token)
        => OcrModelPackages.InstallAsync(model, progress, token);

    /// <summary>
    /// Lets go of everything the layer opened, on the way out of the program. The models and the
    /// capture sessions are the reason this exists: leaving them behind would hold the graphics
    /// device and the loaded models after the last window is gone.
    /// </summary>
    public static void Release()
    {
        // The layer is forgotten even when one of its devices cannot be let go of: the next call
        // must not hand the same half-closed layer out again, and the way out still has the virtual
        // devices to take off the machine.
        var layer = _layer;
        _layer = null;
        layer?.Dispose();
    }

    /// <summary>The layer itself, made the first time anything asks for it.</summary>
    private static WindowsDeviceLayer Layer => _layer ??= new WindowsDeviceLayer
    {
        OcrModel = AppSettings.Shared.LoadOcrModel(),
    };
}
