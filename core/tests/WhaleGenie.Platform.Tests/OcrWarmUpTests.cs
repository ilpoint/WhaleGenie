using System;
using WhaleGenie.Platform.Windows;

namespace WhaleGenie.Platform.Tests;

/// <summary>
/// Preloading the text recognition models: what it saves is the wait the first step that reads text
/// would otherwise pay, and what it costs is the models staying in memory. Warming up twice must not
/// load them twice, and a machine that cannot load them must not have the whole program fall over
/// something nobody asked for yet.
/// </summary>
public class OcrWarmUpTests
{
    [Theory]
    [InlineData(null, "tiny")]
    [InlineData("", "tiny")]
    [InlineData("TINY", "tiny")]
    [InlineData("small", "small")]
    [InlineData("MEDIUM", "medium")]
    [InlineData("unknown", "tiny")]
    public void The_ocr_model_choice_is_kept_to_the_three_known_names(string? choice, string expected)
    {
        Assert.Equal(expected, PaddleOcrModelChoice.Normalize(choice));
    }

    [Theory]
    [InlineData("tiny")]
    [InlineData("small")]
    [InlineData("medium")]
    public void The_model_choice_selects_a_complete_model_bundle(string choice)
    {
        var bundle = PaddleOcrModelChoice.Bundle(choice);

        Assert.NotNull(bundle.Detection);
        Assert.NotNull(bundle.Recognition);
        Assert.NotNull(bundle.Dictionary);
    }

    [Fact]
    public void Warming_up_loads_the_models_once_and_swallows_what_loading_them_says()
    {
        var loads = 0;
        var reader = new PaddleOcrDevice(() =>
        {
            loads++;

            // A machine with no models to load, in the shape a reader would meet one in.
            throw new InvalidOperationException("no models here");
        });

        // Warming up is not the place to report a broken reader: the step that reads text is.
        reader.WarmUp();
        Assert.Equal(1, loads);

        // What loading said is remembered, so nothing is tried a second time.
        reader.WarmUp();
        Assert.Equal(1, loads);
    }
}
