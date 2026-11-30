using WhaleGenie.Models;

namespace WhaleGenie.Domain.Tests;

/// <summary>The replacement table is part of the project's trigger file, not the machine settings.</summary>
public class ProjectKeyReplacementTests
{
    [Fact]
    public void A_replacement_round_trips_in_the_project_trigger_file()
    {
        var triggers = new ProjectTriggers();
        triggers.KeyReplacements.Add(new ProjectKeyReplacement("CapsLock", "Ctrl+Shift+S", false));

        var json = triggers.ToJson();
        var read = ProjectTriggers.FromJson(json);

        var row = Assert.Single(read.KeyReplacements);
        Assert.Equal("CapsLock", row.Source);
        Assert.Equal("Ctrl+Shift+S", row.Target);
        Assert.False(row.Enabled);
    }

    [Fact]
    public void A_copy_carries_the_replacements_without_sharing_them()
    {
        var triggers = new ProjectTriggers();
        triggers.KeyReplacements.Add(new ProjectKeyReplacement("B", "C"));

        var copy = triggers.Copy();
        copy.KeyReplacements[0] = copy.KeyReplacements[0] with { Target = "D" };

        Assert.Equal("C", Assert.Single(triggers.KeyReplacements).Target);
    }

    [Fact]
    public void A_source_is_one_key_while_a_target_may_be_a_chord()
    {
        Assert.True(ProjectKeyReplacement.IsValidSource("CapsLock"));
        Assert.False(ProjectKeyReplacement.IsValidSource("Ctrl+A"));
        Assert.True(ProjectKeyReplacement.IsValidTarget("Ctrl+Shift+S"));
        Assert.True(ProjectKeyReplacement.IsValidTarget("C"));
        Assert.False(ProjectKeyReplacement.IsValidTarget("NotAKey"));
    }
}
