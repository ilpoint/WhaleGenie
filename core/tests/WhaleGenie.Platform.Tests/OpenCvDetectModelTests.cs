using System.IO;
using System.Runtime.InteropServices;
using OpenCvSharp;
using WhaleGenie.Core.Devices;
using WhaleGenie.Platform.Windows;
using Xunit;

namespace WhaleGenie.Platform.Tests;

/// <summary>
/// The real model OpenCV keeps in its DNN test assets, loaded through the same generic entry the
/// detector uses. The blank frame proves loading and forwarding; the dog picture proves the model
/// still produces usable detections after the entry-point change.
/// </summary>
public class OpenCvDetectModelTests
{
    private const string Model = "yolov8n.onnx";
    private const string Dog = "dog416.png";

    [RealSampleFact(Model)]
    public void The_official_yolov8n_model_loads_and_forwards()
    {
        var path = Path.Combine(SampleFiles.Folder, Model);
        var frame = new ImageFrame(640, 640, Grey());

        using var detector = new OpenCvDetectDevice();
        var hits = detector.Detect(path, frame, new DetectionQuery(
            ConfidencePercent: 50, InputSize: 640, IouPercent: 45, Labels: [], Limit: 10));

        Assert.Empty(hits);
    }

    [RealSampleFact(Model, Dog)]
    public void The_official_yolov8n_model_finds_the_dog()
    {
        var path = Path.Combine(SampleFiles.Folder, Model);
        var frame = Read(Path.Combine(SampleFiles.Folder, Dog));

        using var detector = new OpenCvDetectDevice();
        var hits = detector.Detect(path, frame, new DetectionQuery(
            ConfidencePercent: 50, InputSize: 640, IouPercent: 45, Labels: ["dog"], Limit: 10));

        Assert.NotEmpty(hits);
        Assert.All(hits, hit => Assert.Equal("dog", hit.Label));
    }

    private static ImageFrame Read(string path)
    {
        using var image = Cv2.ImRead(path, ImreadModes.Color);
        using var four = new Mat();
        Cv2.CvtColor(image, four, ColorConversionCodes.BGR2BGRA);
        var bytes = new byte[(int)(four.Total() * four.ElemSize())];
        Marshal.Copy(four.Data, bytes, 0, bytes.Length);
        return new ImageFrame(four.Width, four.Height, bytes);
    }

    private static byte[] Grey()
    {
        var pixels = new byte[640 * 640 * 4];
        for (var index = 0; index < pixels.Length; index += 4)
        {
            pixels[index] = 114;
            pixels[index + 1] = 114;
            pixels[index + 2] = 114;
            pixels[index + 3] = 255;
        }

        return pixels;
    }
}
