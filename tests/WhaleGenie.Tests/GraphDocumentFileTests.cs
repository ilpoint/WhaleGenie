using System.IO;
using WhaleGenie.Editor;
using WhaleGenie.Models;

namespace WhaleGenie.Tests;

public class GraphDocumentFileTests
{
    [Fact]
    public void A_graph_written_to_a_file_reads_back_with_the_same_entry()
    {
        var path = Path.GetTempFileName();
        try
        {
            var source = new GraphDocumentService();
            source.Load(new MacroGraph { Entry = "a" });
            source.SaveToFile(path);

            var target = new GraphDocumentService();
            target.LoadFromFile(path);

            Assert.Equal("a", target.Current.Entry);
            Assert.Equal(1, target.Revision);
        }
        finally
        {
            File.Delete(path);
        }
    }

    [Fact]
    public void A_file_that_is_not_an_object_is_rejected()
    {
        var path = Path.GetTempFileName();
        try
        {
            File.WriteAllText(path, "[]");
            var service = new GraphDocumentService();

            Assert.Throws<InvalidDataException>(() => service.LoadFromFile(path));
        }
        finally
        {
            File.Delete(path);
        }
    }
}
