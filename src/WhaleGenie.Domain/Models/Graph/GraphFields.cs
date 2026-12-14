namespace WhaleGenie.Models;

/// <summary>
/// Names that belong to the macro graph file format. They are file format, so a reader, a writer
/// and a validator all spell them from here.
/// </summary>
public static class GraphFields
{
    public const string Graph = "graph";

    public const string Entry = "entry";

    public const string Nodes = "nodes";

    public const string Edges = "edges";

    public const string Groups = "groups";

    public const string Viewport = "viewport";

    public const string Id = "id";

    public const string Type = "type";

    public const string Title = "title";

    public const string X = "x";

    public const string Y = "y";

    public const string Params = "params";

    public const string Meta = "meta";

    public const string Pins = "pins";

    public const string Lists = "lists";

    public const string Kind = "kind";

    public const string From = "from";

    public const string To = "to";

    public const string Node = "node";

    public const string Port = "port";

    public const string Label = "label";

    public const string Width = "width";

    public const string Height = "height";

    public const string Tx = "tx";

    public const string Ty = "ty";

    public const string Zoom = "zoom";

    public const string Exec = "exec";

    public const string Data = "data";

    /// <summary>The control edge a failed node takes instead of its normal execution edge.</summary>
    public const string Error = "error";

    public const string ExecIn = "exec-in";

    public const string ExecOut = "exec-out";

    /// <summary>The source port of an error edge.</summary>
    public const string ErrorOut = "error-out";
}
