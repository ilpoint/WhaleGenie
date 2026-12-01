using System;
using System.Buffers;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;

namespace WhaleGenie.Platform.Windows;

/// <summary>
/// Reads the class names Ultralytics writes into an ONNX model's metadata. OpenCV returns an
/// inference network and drops that metadata, so the model file itself has to be read.
/// </summary>
internal static class OnnxModelMetadata
{
    private const int MetadataField = 14;
    private const long MaximumMetadataBytes = 8L * 1024 * 1024;

    /// <summary>
    /// The names embedded in an ONNX model, in class-number order. A file that cannot be read or
    /// has no usable names gives an empty list; the label file remains the fallback.
    /// </summary>
    internal static IReadOnlyList<string> Names(string path)
    {
        try
        {
            using var stream = File.OpenRead(path);
            var metadata = ReadMetadata(stream);
            return metadata.TryGetValue("names", out var value) ? ParseNames(value) : [];
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException
            or InvalidDataException or FormatException or OverflowException
            or NotSupportedException or JsonException)
        {
            return [];
        }
    }

    /// <summary>
    /// Parses the two forms Ultralytics has written: a JSON object and the Python dictionary repr
    /// used by older exporters, where names may contain commas, colons and escaped quotes.
    /// </summary>
    internal static IReadOnlyList<string> ParseNames(string text)
    {
        var value = text.Trim();
        if (value.Length == 0)
        {
            return [];
        }

        if (value[0] == '{' && TryJsonNames(value, out var jsonNames))
        {
            return jsonNames;
        }

        if (value[0] == '[' && TryJsonNames(value, out var jsonList))
        {
            return jsonList;
        }

        return value[0] switch
        {
            '{' => ParseMapping(value),
            '[' => ParseList(value),
            _ => [],
        };
    }

    private static bool TryJsonNames(string text, out IReadOnlyList<string> names)
    {
        names = [];
        try
        {
            using var document = JsonDocument.Parse(text);
            if (document.RootElement.ValueKind == JsonValueKind.Object)
            {
                var values = new SortedDictionary<int, string>();
                foreach (var property in document.RootElement.EnumerateObject())
                {
                    if (int.TryParse(property.Name, NumberStyles.None,
                        CultureInfo.InvariantCulture, out var index)
                        && index >= 0
                        && property.Value.ValueKind == JsonValueKind.String)
                    {
                        values[index] = property.Value.GetString() ?? string.Empty;
                    }
                }

                names = Build(values);
                return names.Count > 0;
            }

            if (document.RootElement.ValueKind == JsonValueKind.Array)
            {
                names =
                [
                    .. document.RootElement.EnumerateArray()
                        .Where(item => item.ValueKind == JsonValueKind.String)
                        .Select(item => item.GetString() ?? string.Empty)
                ];
                return names.Count > 0;
            }
        }
        catch (JsonException)
        {
        }

        return false;
    }

    private static IReadOnlyList<string> ParseMapping(string text)
    {
        var cursor = 0;
        var values = new SortedDictionary<int, string>();
        SkipSpace(text, ref cursor);
        Expect(text, ref cursor, '{');
        SkipSpace(text, ref cursor);
        if (TryPeek(text, cursor) == '}')
        {
            return [];
        }

        while (true)
        {
            SkipSpace(text, ref cursor);
            var index = ReadKey(text, ref cursor);
            SkipSpace(text, ref cursor);
            Expect(text, ref cursor, ':');
            SkipSpace(text, ref cursor);
            values[index] = ReadString(text, ref cursor);
            SkipSpace(text, ref cursor);

            var next = TryPeek(text, cursor);
            if (next == ',')
            {
                cursor++;
                continue;
            }

            if (next == '}')
            {
                cursor++;
                break;
            }

            throw new FormatException("the class-name mapping is not a dictionary");
        }

        SkipSpace(text, ref cursor);
        if (cursor != text.Length)
        {
            throw new FormatException("the class-name mapping has trailing text");
        }

        return Build(values);
    }

    private static IReadOnlyList<string> ParseList(string text)
    {
        var cursor = 0;
        var names = new List<string>();
        SkipSpace(text, ref cursor);
        Expect(text, ref cursor, '[');
        SkipSpace(text, ref cursor);
        if (TryPeek(text, cursor) == ']')
        {
            return [];
        }

        while (true)
        {
            SkipSpace(text, ref cursor);
            names.Add(ReadString(text, ref cursor));
            SkipSpace(text, ref cursor);

            var next = TryPeek(text, cursor);
            if (next == ',')
            {
                cursor++;
                continue;
            }

            if (next == ']')
            {
                cursor++;
                break;
            }

            throw new FormatException("the class-name list is not a list");
        }

        SkipSpace(text, ref cursor);
        if (cursor != text.Length)
        {
            throw new FormatException("the class-name list has trailing text");
        }

        return names;
    }

    private static int ReadKey(string text, ref int cursor)
    {
        if (TryPeek(text, cursor) is '\'' or '"')
        {
            if (int.TryParse(ReadString(text, ref cursor), NumberStyles.None,
                CultureInfo.InvariantCulture, out var quoted))
            {
                return quoted;
            }

            throw new FormatException("a class number is not a number");
        }

        var start = cursor;
        while (cursor < text.Length && char.IsDigit(text[cursor]))
        {
            cursor++;
        }

        if (start == cursor
            || !int.TryParse(text.AsSpan(start, cursor - start), NumberStyles.None,
                CultureInfo.InvariantCulture, out var number))
        {
            throw new FormatException("a class number is not a number");
        }

        return number;
    }

    private static string ReadString(string text, ref int cursor)
    {
        var quote = TryPeek(text, cursor);
        if (quote is not ('\'' or '"'))
        {
            throw new FormatException("a class name is not quoted");
        }

        cursor++;
        var value = new StringBuilder();
        while (cursor < text.Length)
        {
            var character = text[cursor++];
            if (character == quote)
            {
                return value.ToString();
            }

            if (character != '\\')
            {
                value.Append(character);
                continue;
            }

            if (cursor >= text.Length)
            {
                break;
            }

            var escape = text[cursor++];
            switch (escape)
            {
                case '\\':
                case '\'':
                case '"':
                    value.Append(escape);
                    break;
                case 'n':
                    value.Append('\n');
                    break;
                case 'r':
                    value.Append('\r');
                    break;
                case 't':
                    value.Append('\t');
                    break;
                case 'b':
                    value.Append('\b');
                    break;
                case 'f':
                    value.Append('\f');
                    break;
                case 'u':
                    if (!TryReadHex(text, ref cursor, 4, out var code))
                    {
                        throw new FormatException("a class name has a broken escape");
                    }

                    value.Append((char)code);
                    break;
                case 'x':
                    if (!TryReadHex(text, ref cursor, 2, out var byteCode))
                    {
                        throw new FormatException("a class name has a broken escape");
                    }

                    value.Append((char)byteCode);
                    break;
                default:
                    value.Append(escape);
                    break;
            }
        }

        throw new FormatException("a class name is not closed");
    }

    private static bool TryReadHex(string text, ref int cursor, int count, out int value)
    {
        value = 0;
        if (cursor + count > text.Length)
        {
            return false;
        }

        for (var offset = 0; offset < count; offset++)
        {
            var digit = text[cursor + offset];
            var number = digit switch
            {
                >= '0' and <= '9' => digit - '0',
                >= 'a' and <= 'f' => digit - 'a' + 10,
                >= 'A' and <= 'F' => digit - 'A' + 10,
                _ => -1,
            };
            if (number < 0)
            {
                return false;
            }

            value = (value * 16) + number;
        }

        cursor += count;
        return true;
    }

    private static IReadOnlyList<string> Build(SortedDictionary<int, string> values)
    {
        if (values.Count == 0 || values.Keys.Any(index => index < 0))
        {
            return [];
        }

        var largest = values.Keys.Max();
        if (largest > 100_000)
        {
            return [];
        }

        var names = new string[largest + 1];
        Array.Fill(names, string.Empty);
        foreach (var (index, name) in values)
        {
            names[index] = name;
        }

        return names;
    }

    private static Dictionary<string, string> ReadMetadata(Stream stream)
    {
        var metadata = new Dictionary<string, string>(StringComparer.Ordinal);
        while (TryReadVarint(stream, out var key))
        {
            var field = key >> 3;
            var wire = (int)(key & 7);
            if (field == MetadataField && wire == 2)
            {
                var length = ReadVarint(stream);
                if (length > (ulong)MaximumMetadataBytes)
                {
                    SkipBytes(stream, length);
                    continue;
                }

                var payload = new byte[(int)length];
                stream.ReadExactly(payload);
                ReadEntry(payload, metadata);
            }
            else
            {
                SkipField(stream, wire);
            }
        }

        return metadata;
    }

    private static void ReadEntry(byte[] payload, Dictionary<string, string> metadata)
    {
        using var stream = new MemoryStream(payload, writable: false);
        string? key = null;
        string? value = null;
        while (TryReadVarint(stream, out var fieldKey))
        {
            var field = fieldKey >> 3;
            var wire = (int)(fieldKey & 7);
            if ((field == 1 || field == 2) && wire == 2)
            {
                var length = ReadVarint(stream);
                if (length > MaximumMetadataBytes)
                {
                    SkipBytes(stream, length);
                    continue;
                }

                var bytes = new byte[(int)length];
                stream.ReadExactly(bytes);
                if (field == 1)
                {
                    key = Encoding.UTF8.GetString(bytes);
                }
                else
                {
                    value = Encoding.UTF8.GetString(bytes);
                }
            }
            else
            {
                SkipField(stream, wire);
            }
        }

        if (key is not null && value is not null)
        {
            metadata[key] = value;
        }
    }

    private static bool TryReadVarint(Stream stream, out ulong value)
    {
        value = 0;
        for (var shift = 0; shift < 64; shift += 7)
        {
            var next = stream.ReadByte();
            if (next < 0)
            {
                if (shift == 0)
                {
                    return false;
                }

                throw new InvalidDataException("truncated protobuf varint");
            }

            value |= (ulong)(next & 0x7F) << shift;
            if ((next & 0x80) == 0)
            {
                return true;
            }
        }

        throw new InvalidDataException("protobuf varint is too long");
    }

    private static ulong ReadVarint(Stream stream)
        => TryReadVarint(stream, out var value)
            ? value
            : throw new InvalidDataException("missing protobuf varint");

    private static void SkipField(Stream stream, int wire)
    {
        switch (wire)
        {
            case 0:
                _ = ReadVarint(stream);
                return;
            case 1:
                SkipBytes(stream, 8);
                return;
            case 2:
                SkipBytes(stream, ReadVarint(stream));
                return;
            case 5:
                SkipBytes(stream, 4);
                return;
            default:
                throw new InvalidDataException("unsupported protobuf field");
        }
    }

    private static void SkipBytes(Stream stream, ulong count)
    {
        var left = count;
        var buffer = ArrayPool<byte>.Shared.Rent(8192);
        try
        {
            while (left > 0)
            {
                var read = stream.Read(buffer, 0, (int)Math.Min(left, (ulong)buffer.Length));
                if (read == 0)
                {
                    throw new InvalidDataException("truncated protobuf field");
                }

                left -= (ulong)read;
            }
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer);
        }
    }

    private static void SkipSpace(string text, ref int cursor)
    {
        while (cursor < text.Length && char.IsWhiteSpace(text[cursor]))
        {
            cursor++;
        }
    }

    private static char TryPeek(string text, int cursor)
        => cursor < text.Length ? text[cursor] : '\0';

    private static void Expect(string text, ref int cursor, char expected)
    {
        if (TryPeek(text, cursor) != expected)
        {
            throw new FormatException($"expected '{expected}' in class names");
        }

        cursor++;
    }
}
