using System.IO;
using WhaleGenie.Platform.Windows;
using WhaleGenie.TestSupport;
using Xunit;

namespace WhaleGenie.Platform.Tests;

/// <summary>
/// ONNX metadata is the third place class names can come from: a model with no label file still
/// has to know what its class numbers mean.
/// </summary>
public class OnnxModelMetadataTests
{
    [Fact]
    public void Python_dictionary_names_keep_commas_colons_and_quotes()
    {
        var names = OnnxModelMetadata.ParseNames(
            "{0: 'person', 1: 'dog\\'s toy', 2: 'a, b: c'}");

        Assert.Equal(["person", "dog's toy", "a, b: c"], names);
    }

    [Fact]
    public void Json_names_are_read_as_well()
    {
        var names = OnnxModelMetadata.ParseNames("""{"0":"person","1":"dog, toy"}""");

        Assert.Equal(["person", "dog, toy"], names);
    }

    [Fact]
    public void A_sparse_mapping_keeps_the_class_numbers_it_names()
    {
        var names = OnnxModelMetadata.ParseNames("{0: 'person', 2: 'car'}");

        Assert.Equal(["person", "", "car"], names);
    }

    [RealSampleFact("yolov8n.onnx")]
    public void The_official_model_carries_its_class_names()
    {
        var names = OnnxModelMetadata.Names(Path.Combine(SampleFiles.Folder, "yolov8n.onnx"));

        Assert.Equal(80, names.Count);
        Assert.Equal("person", names[0]);
        Assert.Equal("dog", names[16]);
        Assert.Equal("toothbrush", names[79]);
    }
}
