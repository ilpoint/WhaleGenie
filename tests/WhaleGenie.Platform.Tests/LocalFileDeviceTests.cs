using System;
using System.IO;
using System.Threading;

using WhaleGenie.Core.Devices;
using WhaleGenie.Core.Execution;
using WhaleGenie.Platform.Windows;

namespace WhaleGenie.Platform.Tests;

/// <summary>
/// The file device's own packing. Whether the folder goes into the archive under its own name is a
/// question about what lands on disk, so it is asked of the real device rather than the stand-in.
/// </summary>
public class LocalFileDeviceTests
{
    [Fact]
    public void A_refused_file_operation_reports_its_reason()
    {
        Assert.Equal(RunKeys.FileLocked,
            LocalFileDevice.FailureFor("report.csv", new FaultingIOException(32)).Key);
        Assert.Equal(RunKeys.FileLocked,
            LocalFileDevice.FailureFor("report.csv", new FaultingIOException(33)).Key);
        Assert.Equal(RunKeys.FileAccessDenied,
            LocalFileDevice.FailureFor("report.csv", new FaultingIOException(5)).Key);
        Assert.Equal(RunKeys.FileNoSpace,
            LocalFileDevice.FailureFor("report.csv", new FaultingIOException(112)).Key);
        Assert.Equal(RunKeys.FilePathInvalid,
            LocalFileDevice.FailureFor("report.csv", new ArgumentException("bad path")).Key);
        Assert.Equal(RunKeys.FileFailed,
            LocalFileDevice.FailureFor("report.csv", new IOException("unknown")).Key);
    }

    private sealed class FaultingIOException : IOException
    {
        public FaultingIOException(int code) : base("the file was refused")
            => HResult = unchecked((int)0x80070000 | code);
    }
    [Fact]
    public void Unpacking_can_replace_skip_or_number_a_file_that_is_already_there()
    {
        var folder = Directory.CreateTempSubdirectory("whalegenie-unzip-");
        try
        {
            Directory.CreateDirectory(Path.Combine(folder.FullName, "photos"));
            File.WriteAllText(Path.Combine(folder.FullName, "photos", "one.txt"), "from zip");
            var files = new LocalFileDevice(folder.FullName);
            files.Zip("photos", "pack.zip", includeTopFolder: false);
            Directory.CreateDirectory(Path.Combine(folder.FullName, "out"));
            var target = Path.Combine(folder.FullName, "out", "one.txt");
            File.WriteAllText(target, "keep");

            files.Unzip("pack.zip", "out", "skip");
            Assert.Equal("keep", File.ReadAllText(target));

            files.Unzip("pack.zip", "out", "unique");
            Assert.Equal("keep", File.ReadAllText(target));
            Assert.Equal("from zip", File.ReadAllText(
                Path.Combine(folder.FullName, "out", "one (2).txt")));
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    [Fact]
    public void A_cancelled_transfer_does_not_start()
    {
        var folder = Directory.CreateTempSubdirectory("whalegenie-cancel-");
        try
        {
            var source = Path.Combine(folder.FullName, "one.txt");
            File.WriteAllText(source, "one");
            var target = Path.Combine(folder.FullName, "two.txt");
            var files = new LocalFileDevice(folder.FullName);
            using var cancelled = new CancellationTokenSource();
            cancelled.Cancel();

            Assert.Throws<OperationCanceledException>(() => files.Copy("one.txt", "two.txt", cancelled.Token));
            Assert.Throws<OperationCanceledException>(() => files.Zip(".", "all.zip", false, cancelled.Token));
            Assert.False(File.Exists(target));
            Assert.False(File.Exists(Path.Combine(folder.FullName, "all.zip")));
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    /// <summary>
    /// The two answers to "does the folder go in as well" have to differ on disk, not only in the
    /// call that was made. This packs the same folder both ways, unpacks both, and writes over an
    /// archive an earlier run left behind, which is what a macro on its second run does.
    /// </summary>
    [Fact]
    public void A_packed_folder_keeps_its_own_name_only_when_it_is_asked_to()
    {
        var folder = Directory.CreateTempSubdirectory("whalegenie-zip-");
        try
        {
            Directory.CreateDirectory(Path.Combine(folder.FullName, "photos"));
            File.WriteAllText(Path.Combine(folder.FullName, "photos", "one.txt"), "one");
            var files = new LocalFileDevice(folder.FullName);
            files.Zip("photos", "inside.zip", includeTopFolder: false);
            files.Unzip("inside.zip", "inside", "overwrite");
            files.Zip("photos", "outside.zip", includeTopFolder: true);
            files.Unzip("outside.zip", "outside", "overwrite");
            // The same archive written a second time: the packer refuses a file that is there.
            files.Zip("photos", "inside.zip", includeTopFolder: false);
            Assert.True(File.Exists(Path.Combine(folder.FullName, "inside", "one.txt")));
            Assert.True(File.Exists(Path.Combine(folder.FullName, "outside", "photos", "one.txt")));
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }
}
