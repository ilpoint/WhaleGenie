using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;
using WhaleGenie.ContractsGen;
using WhaleGenie.Localization;

var target = args.Length > 0
    ? args[0]
    : Path.Combine("webui", "src", "shared", "bridge", "generated");
var full = Path.GetFullPath(target);
var directory = Path.HasExtension(full) ? Path.GetDirectoryName(full)! : full;
Directory.CreateDirectory(directory);
File.WriteAllText(Path.Combine(directory, "types.ts"), ContractGenerator.Generate());
File.WriteAllText(Path.Combine(directory, "methods.ts"), ContractGenerator.GenerateMethods());

// The browser mock shows the same words the program does. Reading the one table keeps a copied
// word list from drifting; only the words the page actually names are emitted, so the production
// bundle does not carry the whole table.
var webSrc = Path.Combine(directory, "..", "..", "..");
var used = UsedKeys(Path.GetFullPath(webSrc));
// The problem panel builds its key from the validator's code, so these names are not written as
// literals in the page; without them the mock would answer with the bare key.
foreach (var key in Strings.English.Keys.Where(key => key.StartsWith("Graph.Problem.", StringComparison.Ordinal)))
{
    used.Add(key);
}

var languages = new
{
    en = Filtered(Strings.English, used),
    zh = Filtered(Strings.Chinese, used),
};
File.WriteAllText(Path.Combine(directory, "strings.json"), JsonSerializer.Serialize(languages,
    new JsonSerializerOptions
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    }) + "\n");
Console.WriteLine($"wrote {directory}");

static SortedDictionary<string, string> Filtered(Dictionary<string, string> table, HashSet<string> used)
{
    var copy = new SortedDictionary<string, string>(StringComparer.Ordinal);
    foreach (var (key, value) in table)
    {
        if (used.Contains(key))
        {
            copy[key] = value;
        }
    }

    return copy;
}

// Every dotted name the page mentions, however it is quoted. The mock only has to answer the
// words the page asks for; the real host still sends the whole table. The canvas is drawn in
// .tsx files, so those are read as well.
static HashSet<string> UsedKeys(string sourceFolder)
{
    var keys = new HashSet<string>(StringComparer.Ordinal);
    if (!Directory.Exists(sourceFolder))
    {
        return keys;
    }

    foreach (var pattern in new[] { "*.ts", "*.tsx" })
        foreach (var file in Directory.EnumerateFiles(sourceFolder, pattern, SearchOption.AllDirectories))
        {
            if (file.Contains(Path.Combine("bridge", "generated"), StringComparison.Ordinal))
            {
                continue;
            }

            var text = File.ReadAllText(file);
            foreach (System.Text.RegularExpressions.Match match in
                     System.Text.RegularExpressions.Regex.Matches(text,
                         @"[""']([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)[""']"))
            {
                keys.Add(match.Groups[1].Value);
            }
        }

    return keys;
}
