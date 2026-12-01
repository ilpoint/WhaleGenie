using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.IO.Enumeration;
using System.Linq;
using System.Security;
using System.Threading;

namespace WhaleGenie.Platform.Windows;

/// <summary>
/// Files on this machine. A path the macro writes on its own is taken to be inside the
/// macros folder, so a shared macro keeps its data together instead of scattering it
/// wherever WhaleGenie happened to be started from. A full path is used as written.
/// </summary>
public sealed class LocalFileDevice : IFileDevice
{
    /// <summary>
    /// Where a path a macro writes on its own is looked for when nothing else is said. The
    /// interface asks here too, so a path picked out of a dialog is stored the same way one typed
    /// by hand would be read.
    /// </summary>
    public static string DefaultBaseFolder { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "WhaleGenie");

    public LocalFileDevice(string? baseFolder = null)
    {
        BaseFolder = string.IsNullOrWhiteSpace(baseFolder)
            ? DefaultBaseFolder
            : baseFolder;
    }

    public string BaseFolder { get; }

    public string Resolve(string path) => Full(path);

    public bool Exists(string path)
    {
        var full = Full(path);
        return File.Exists(full) || Directory.Exists(full);
    }

    public DateTimeOffset? LastWritten(string path)
    {
        var full = Full(path);
        try
        {
            return File.Exists(full) ? File.GetLastWriteTimeUtc(full) : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException
            or ArgumentException or NotSupportedException or SecurityException)
        {
            return null;
        }
    }

    public string ReadText(string path, string encoding)
    {
        var full = Full(path);
        if (!File.Exists(full))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, path);
        }

        // The bytes are read whole rather than handed to a reader with an encoding on it, because
        // which encoding they are in is a question about the bytes. A file with no mark that cannot
        // be UTF-8 is this machine's own code page, and only looking at the bytes can say so.
        return Attempt(path, () => TextEncoding.Read(File.ReadAllBytes(full), encoding));
    }

    public void WriteText(string path, string text, bool append, string encoding)
    {
        var full = Full(path);
        var written = TextEncoding.Resolve(encoding);
        Attempt(path, () =>
        {
            var folder = Path.GetDirectoryName(full);
            if (!string.IsNullOrEmpty(folder))
            {
                Directory.CreateDirectory(folder);
            }

            if (append)
            {
                File.AppendAllText(full, text, written);
            }
            else
            {
                File.WriteAllText(full, text, written);
            }

            return true;
        });
    }

    public bool HasOpenLine(string path, string encoding)
    {
        var full = Full(path);
        if (!File.Exists(full))
        {
            return false;
        }

        return Attempt(path, () =>
        {
            using var file = File.OpenRead(full);
            if (file.Length == 0)
            {
                return false;
            }

            // The question is about the end of the file, so only the end is read: the file could be
            // a log with a year of lines in it. It is answered from the bytes rather than by decoding
            // them, because the tail can begin in the middle of a character, and a decoder handed
            // those bytes takes the break for the second half of the one before it — measured, on a
            // file ending in 世界 followed by a break. Every encoding the editor offers spells the
            // break itself in ASCII, in two bytes when the encoding is a wide one.
            var take = (int)Math.Min(8, file.Length);
            file.Seek(-take, SeekOrigin.End);
            var tail = new byte[take];
            file.ReadExactly(tail);

            if (TextEncoding.Wide(encoding))
            {
                return take < 2 || tail[^1] != 0x00 || tail[^2] is not (0x0A or 0x0D);
            }

            return tail[^1] is not (0x0A or 0x0D);
        });
    }

    public void WriteBytes(string path, byte[] bytes)
    {
        var full = Full(path);
        Attempt(path, () =>
        {
            var folder = Path.GetDirectoryName(full);
            if (!string.IsNullOrEmpty(folder))
            {
                Directory.CreateDirectory(folder);
            }

            File.WriteAllBytes(full, bytes);
            return true;
        });
    }

    public byte[] ReadBytes(string path)
    {
        var full = Full(path);
        if (!File.Exists(full))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, path);
        }

        return Attempt(path, () => File.ReadAllBytes(full));
    }

    public Stream OpenRead(string path)
    {
        var full = Full(path);
        if (!File.Exists(full))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, path);
        }

        return Attempt(path, () => File.OpenRead(full));
    }

    public void Delete(string path, bool toRecycleBin)
    {
        var full = Full(path);
        if (!File.Exists(full))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, path);
        }

        Attempt(path, () =>
        {
            if (toRecycleBin)
            {
                // The Windows shell does this, and the shell puts the file where the Recycle Bin
                // picks it up: a macro that deletes the wrong thing can be undone by a person,
                // which is worth more than the byte-for-byte speed of File.Delete.
                Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(full,
                    Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs,
                    Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
            }
            else
            {
                File.Delete(full);
            }

            return true;
        });
    }

    public void Copy(string from, string to)
        => Copy(from, to, CancellationToken.None);

    public void Copy(string from, string to, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        var source = Full(from);
        if (!File.Exists(source))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, from);
        }

        var target = Full(to);
        Attempt(from, () =>
        {
            var folder = Path.GetDirectoryName(target);
            if (!string.IsNullOrEmpty(folder))
            {
                Directory.CreateDirectory(folder);
            }

            using var input = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Read);
            using var output = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None);
            var buffer = new byte[81920];
            int read;
            while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
            {
                token.ThrowIfCancellationRequested();
                output.Write(buffer, 0, read);
            }

            return true;
        });
    }

    public void Unzip(string from, string folder, string ifExists)
        => Unzip(from, folder, ifExists, CancellationToken.None);

    public void Unzip(string from, string folder, string ifExists, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        var source = Full(from);
        if (!File.Exists(source))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, from);
        }

        var target = Full(folder);
        var policy = ifExists.Trim().ToLowerInvariant();
        try
        {
            Attempt(from, () =>
            {
                Directory.CreateDirectory(target);
                using var archive = ZipFile.OpenRead(source);
                foreach (var entry in archive.Entries)
                {
                    token.ThrowIfCancellationRequested();
                    var destination = SafeEntry(target, entry);
                    if (entry.Name.Length == 0)
                    {
                        Directory.CreateDirectory(destination);
                        continue;
                    }

                    if (File.Exists(destination))
                    {
                        if (policy == "skip")
                        {
                            continue;
                        }

                        if (policy == "unique")
                        {
                            destination = FreeName(destination);
                        }
                    }

                    Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
                    entry.ExtractToFile(destination, overwrite: true);
                }

                return true;
            });
        }
        catch (InvalidDataException)
        {
            // A file that is not an archive at all, or one that was cut off halfway through:
            // what the archive reader says about it is nothing a macro author can act on.
            throw new DeviceActionException(RunKeys.BadZip, from);
        }
    }

    public void Zip(string folder, string to, bool includeTopFolder)
        => Zip(folder, to, includeTopFolder, CancellationToken.None);

    public void Zip(string folder, string to, bool includeTopFolder, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        var source = Full(folder);
        if (!Directory.Exists(source))
        {
            throw new DeviceActionException(RunKeys.FolderNotFound, folder);
        }

        var target = Full(to);
        Attempt(folder, () =>
        {
            var parent = Path.GetDirectoryName(target);
            if (!string.IsNullOrEmpty(parent))
            {
                Directory.CreateDirectory(parent);
            }

            // CreateFromDirectory opens the file as "must not be there", so packing over a zip an
            // earlier run left behind would fail on a field whose own text promises a replace.
            if (File.Exists(target))
            {
                File.Delete(target);
            }

            using var archive = ZipFile.Open(target, ZipArchiveMode.Create);
            foreach (var file in Directory.EnumerateFiles(source, "*", SearchOption.AllDirectories))
            {
                token.ThrowIfCancellationRequested();
                var relative = Path.GetRelativePath(source, file).Replace('\\', '/');
                var entry = includeTopFolder
                    ? Path.GetFileName(source) + "/" + relative
                    : relative;
                archive.CreateEntryFromFile(file, entry, CompressionLevel.Optimal);
            }

            return true;
        });
    }

    public void CreateFolder(string path)
    {
        var full = Full(path);
        Attempt(path, () =>
        {
            Directory.CreateDirectory(full);
            return true;
        });
    }

    public void DeleteFolder(string path, bool recurse)
    {
        var full = Full(path);
        if (!Directory.Exists(full))
        {
            throw new DeviceActionException(RunKeys.FolderNotFound, path);
        }

        Attempt(path, () =>
        {
            Directory.Delete(full, recurse);
            return true;
        });
    }

    public void Move(string from, string to)
    {
        var source = Full(from);
        if (!File.Exists(source))
        {
            throw new DeviceActionException(RunKeys.FileNotFound, from);
        }

        var target = Full(to);
        Attempt(from, () =>
        {
            var folder = Path.GetDirectoryName(target);
            if (!string.IsNullOrEmpty(folder))
            {
                Directory.CreateDirectory(folder);
            }

            File.Move(source, target, overwrite: true);
            return true;
        });
    }

    public IReadOnlyList<FileEntry> List(string folder, IReadOnlyList<string> patterns, bool recurse,
        int depth, ListKind kind = ListKind.Files)
    {
        var full = Full(folder);
        if (!Directory.Exists(full))
        {
            throw new DeviceActionException(RunKeys.FolderNotFound, folder);
        }

        var wanted = patterns.Count == 0 ? ["*"] : patterns;
        var found = Attempt(folder, () =>
        {
            var entries = new List<FileEntry>();
            Walk(new DirectoryInfo(full), wanted, recurse ? depth : 0, kind, entries);
            return (IReadOnlyList<FileEntry>)entries;
        });

        // The same file can answer to two filters (`*.txt` and `report*`), and a macro that loops
        // over the list must not do the same thing twice.
        return [.. found.DistinctBy(entry => entry.Path, StringComparer.OrdinalIgnoreCase)];
    }

    /// <summary>
    /// Collects what is in one folder, then what is in the folders under it while
    /// <paramref name="left"/> still allows it: zero is this folder alone, and anything below zero
    /// is no end to it. What counts as "in" is <paramref name="kind"/>: files, folders, or both —
    /// a macro that does something to each subfolder has no other way to learn their names.
    /// </summary>
    private static void Walk(DirectoryInfo folder, IReadOnlyList<string> patterns, int left,
        ListKind kind, List<FileEntry> into)
    {
        if (kind is ListKind.Files or ListKind.Both)
        {
            foreach (var file in folder.EnumerateFiles())
            {
                if (patterns.Any(pattern => FileSystemName.MatchesSimpleExpression(pattern, file.Name)))
                {
                    into.Add(new FileEntry(file.FullName, file.Name, file.DirectoryName ?? "",
                        file.Length, file.CreationTime, file.LastWriteTime, file.LastAccessTime));
                }
            }
        }

        var children = folder.EnumerateDirectories().ToArray();
        if (kind is ListKind.Folders or ListKind.Both)
        {
            foreach (var child in children)
            {
                // 文件夹没有"大小"：给 0，读的人在排序或按大小筛的时候看得见这一点。
                if (patterns.Any(pattern => FileSystemName.MatchesSimpleExpression(pattern, child.Name)))
                {
                    into.Add(new FileEntry(child.FullName, child.Name, child.Parent?.FullName ?? "",
                        0, child.CreationTime, child.LastWriteTime, child.LastAccessTime));
                }
            }
        }

        if (left == 0)
        {
            return;
        }

        foreach (var child in children)
        {
            Walk(child, patterns, left < 0 ? left : left - 1, kind, into);
        }
    }

    /// <summary>Where a path points: inside the macros folder unless it is a full path.</summary>
    private string Full(string path)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            throw new DeviceActionException(RunKeys.MissingPath);
        }

        return Path.IsPathRooted(path) ? path : Path.Combine(BaseFolder, path);
    }

    /// <summary>Turns whatever the file system refused into something the step can report.</summary>
    private static string FreeName(string path)
    {
        var folder = Path.GetDirectoryName(path) ?? string.Empty;
        var stem = Path.GetFileNameWithoutExtension(path);
        var extension = Path.GetExtension(path);
        for (var number = 2; number < 10_000; number++)
        {
            var candidate = Path.Combine(folder, $"{stem} ({number}){extension}");
            if (!File.Exists(candidate))
            {
                return candidate;
            }
        }

        throw new DeviceActionException(RunKeys.NoFreeName, path);
    }

    /// <summary>
    /// Resolves an archive entry under the target folder and refuses one that would leave it.
    /// The framework's extractor had this guard; the cancellable path has to carry it too.
    /// </summary>
    private static string SafeEntry(string root, ZipArchiveEntry entry)
    {
        var full = Path.GetFullPath(Path.Combine(root, entry.FullName));
        var prefix = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar)
            + Path.DirectorySeparatorChar;
        if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
        {
            throw new IOException("The archive entry leaves its folder: " + entry.FullName);
        }

        return full;
    }

    private static T Attempt<T>(string path, Func<T> action)
    {
        try
        {
            return action();
        }
        catch (Exception error) when (error is IOException
                                          or UnauthorizedAccessException
                                          or NotSupportedException
                                          or ArgumentException
                                          or System.Security.SecurityException)
        {
            throw FailureFor(path, error);
        }
    }

    /// <summary>
    /// Turns a refused file operation into the reason a macro can branch on. The Windows error
    /// codes arrive inside an IOException's HResult; the remaining exceptions name their cause
    /// directly. Anything else keeps the old general key, with the path and the system message
    /// left in the detail.
    /// </summary>
    internal static DeviceActionException FailureFor(string path, Exception error)
    {
        var key = error switch
        {
            UnauthorizedAccessException or System.Security.SecurityException
                => RunKeys.FileAccessDenied,
            PathTooLongException => RunKeys.FilePathInvalid,
            ArgumentException or NotSupportedException => RunKeys.FilePathInvalid,
            IOException io when HasCode(io, ErrorSharingViolation) || HasCode(io, ErrorLockViolation)
                => RunKeys.FileLocked,
            IOException io when HasCode(io, ErrorAccessDenied) => RunKeys.FileAccessDenied,
            IOException io when HasCode(io, ErrorDiskFull) || HasCode(io, ErrorHandleDiskFull)
                => RunKeys.FileNoSpace,
            _ => RunKeys.FileFailed,
        };
        return new DeviceActionException(key, $"{path}: {error.Message}");
    }

    private static bool HasCode(Exception error, int code)
        => error.HResult == code || (error.HResult & 0xFFFF) == code;

    private const int ErrorAccessDenied = 5;
    private const int ErrorSharingViolation = 32;
    private const int ErrorLockViolation = 33;
    private const int ErrorHandleDiskFull = 39;
    private const int ErrorDiskFull = 112;
}
