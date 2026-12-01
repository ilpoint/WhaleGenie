using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.Loader;
using System.Threading;
using System.Threading.Tasks;
using NuGet.Common;
using NuGet.Versioning;
using Sdcb.SimdPaddleOCR.ModelProvider;

namespace WhaleGenie.Platform.Windows;

/// <summary>
/// The optional PP-OCR models. Tiny is compiled into the program; Small and Medium are downloaded
/// from the official Sdcb packages into the person's local WhaleGenie folder. The packages contain
/// only model data, so downloading one does not install another copy of the OCR engine.
/// </summary>
public static class OcrModelPackages
{
    public const string SmallPackage = "Sdcb.SimdPaddleOCR.Models.ChineseV6Small";
    public const string MediumPackage = "Sdcb.SimdPaddleOCR.Models.ChineseV6Medium";

    private const string SmallVersion = "1.0.0";
    private const string MediumVersion = "1.0.0";

    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static string _folder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "WhaleGenie", "models");

    /// <summary>The local package cache, kept under the same state folder as settings and logs.</summary>
    public static string Folder => _folder;

    /// <summary>Points the cache at another folder for a check that does not touch a real profile.</summary>
    internal static void UseFolder(string folder) => _folder = folder;

    /// <summary>Whether the package for a choice is already unpacked and loadable.</summary>
    public static bool IsInstalled(string? choice)
    {
        var path = AssemblyPath(choice);
        return path is not null && File.Exists(path);
    }

    /// <summary>The model DLL for a choice, or null for Tiny and unknown choices.</summary>
    public static string? AssemblyPath(string? choice) => PaddleOcrModelChoice.Normalize(choice) switch
    {
        PaddleOcrModelChoice.Small => Path.Combine(_folder, SmallPackage, SmallVersion,
            "lib", "netstandard2.0", SmallPackage + ".dll"),
        PaddleOcrModelChoice.Medium => Path.Combine(_folder, MediumPackage, MediumVersion,
            "lib", "netstandard2.0", MediumPackage + ".dll"),
        _ => null,
    };

    /// <summary>
    /// Downloads the package for a choice, with the dependencies the package declares. The store
    /// verifies the package through NuGet.Protocol; it keeps one version of each package, so a
    /// second attempt does not leave two answers on disk.
    /// </summary>
    public static async Task InstallAsync(string? choice, Action<string>? progress,
        CancellationToken token)
    {
        var (id, version) = PackageFor(choice);
        await Gate.WaitAsync(token);
        try
        {
            if (IsInstalled(choice))
            {
                return;
            }

            var store = new NuGetStore(_folder);
            await store.Fetch(
                [new NuGetStore.Wanted(id, NuGetVersion.Parse(version))],
                NullLogger.Instance,
                progress ?? (_ => { }),
                token);

            if (!IsInstalled(choice))
            {
                throw new InvalidOperationException($"{id} {version} did not contain its model DLL");
            }
        }
        finally
        {
            Gate.Release();
        }
    }

    /// <summary>
    /// Loads one downloaded model and returns its bundle. The orientation dependency is loaded
    /// first when it is present in the package cache; an application that also has the Tiny model
    /// already carries that assembly beside the executable.
    /// </summary>
    internal static PaddleOcrModelBundle LoadBundle(string? choice)
    {
        var path = AssemblyPath(choice)
            ?? throw new InvalidOperationException("Tiny is built into the program");
        if (!File.Exists(path))
        {
            throw new InvalidOperationException(
                $"{Path.GetFileName(path)} has not been downloaded");
        }

        var orientation = Directory.EnumerateFiles(_folder,
                "Sdcb.SimdPaddleOCR.Models.TextLineOrientation.dll", SearchOption.AllDirectories)
            .FirstOrDefault();
        if (orientation is not null)
        {
            LoadOnce(orientation);
        }

        var assembly = LoadOnce(path);
        var typeName = PaddleOcrModelChoice.Normalize(choice) == PaddleOcrModelChoice.Small
            ? "Sdcb.SimdPaddleOCR.Models.ChineseV6Small.ChineseV6SmallModels"
            : "Sdcb.SimdPaddleOCR.Models.ChineseV6Medium.ChineseV6MediumModels";
        var type = assembly.GetType(typeName)
            ?? throw new InvalidOperationException($"the package has no {typeName}");
        var property = type.GetProperty("Default", BindingFlags.Public | BindingFlags.Static)
            ?? throw new InvalidOperationException($"the package has no {typeName}.Default");
        return property.GetValue(null) as PaddleOcrModelBundle
            ?? throw new InvalidOperationException($"{typeName}.Default is not an OCR bundle");
    }

    private static (string Id, string Version) PackageFor(string? choice)
        => PaddleOcrModelChoice.Normalize(choice) switch
        {
            PaddleOcrModelChoice.Small => (SmallPackage, SmallVersion),
            PaddleOcrModelChoice.Medium => (MediumPackage, MediumVersion),
            _ => throw new InvalidOperationException("Tiny is built into the program"),
        };

    private static Assembly LoadOnce(string path)
    {
        var name = Path.GetFileNameWithoutExtension(path);
        var loaded = AssemblyLoadContext.Default.Assemblies.FirstOrDefault(assembly =>
            string.Equals(assembly.GetName().Name, name, StringComparison.OrdinalIgnoreCase));
        return loaded ?? AssemblyLoadContext.Default.LoadFromAssemblyPath(path);
    }
}
