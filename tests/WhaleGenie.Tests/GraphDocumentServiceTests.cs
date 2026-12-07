using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

public class GraphDocumentServiceTests
{
    [Fact]
    public void Loading_bumps_the_revision_and_raises_changed()
    {
        var service = new GraphDocumentService();
        var changed = 0;
        service.Changed += () => changed++;

        service.Load(new MacroGraph { Entry = "a" });

        Assert.Equal("a", service.Current.Entry);
        Assert.Equal(1, service.Revision);
        Assert.Equal(1, changed);
    }

    [Fact]
    public void Applying_a_draft_at_the_current_revision_replaces_the_graph()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });

        var result = service.Apply(new MacroGraph { Entry = "b" }, service.Revision);

        Assert.Equal(GraphApplyResult.Applied, result);
        Assert.Equal("b", service.Current.Entry);
        Assert.Equal(2, service.Revision);
    }

    [Fact]
    public void Applying_a_draft_at_an_old_revision_conflicts_and_keeps_the_graph()
    {
        var service = new GraphDocumentService();
        service.Load(new MacroGraph { Entry = "a" });

        var result = service.Apply(new MacroGraph { Entry = "b" }, 0);

        Assert.Equal(GraphApplyResult.Conflict, result);
        Assert.Equal("a", service.Current.Entry);
        Assert.Equal(1, service.Revision);
    }
}
