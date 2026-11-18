namespace Tomteplan.Core;

/// <summary>A person who owns projects. Today there is exactly one: the built-in anonymous user.</summary>
public sealed class User
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public bool Anonymous { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// <summary>
/// A saved plan. The plan itself is one JSON document: the browser owns its meaning and the format
/// changes often, so the server stores it whole instead of splitting it into tables.
/// </summary>
public sealed class Project
{
    public string Id { get; set; } = "";
    public string OwnerId { get; set; } = "";
    public string Name { get; set; } = "";
    public string DocumentJson { get; set; } = "{}";
    /// <summary>Goes up by one on every save. A save must name the version it was based on.</summary>
    public int Version { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// <summary>An earlier state of a project, kept so it can be brought back.</summary>
public sealed class ProjectVersion
{
    public long Id { get; set; }
    public string ProjectId { get; set; } = "";
    public int Version { get; set; }
    public string Name { get; set; } = "";
    public string DocumentJson { get; set; } = "{}";
    public DateTime SavedAt { get; set; }
}

/// <summary>A photo, a render or an uploaded picture that belongs to a project. The bytes live in the blob store.</summary>
public sealed class ImageRecord
{
    public string Id { get; set; } = "";
    public string ProjectId { get; set; } = "";
    public string OwnerId { get; set; } = "";
    /// <summary>"" = photo, "render" = AI render, "doc" = uploaded for a document page.</summary>
    public string Kind { get; set; } = "";
    public string Name { get; set; } = "";
    public string Note { get; set; } = "";
    public string ContentType { get; set; } = "application/octet-stream";
    public long Size { get; set; }
    public string StorageKey { get; set; } = "";
    public DateTime CreatedAt { get; set; }

    // set for renders, so results can be compared across providers and models
    public string? RenderProvider { get; set; }
    public string? RenderModel { get; set; }
    public string? RenderQuality { get; set; }
    public string? RenderDirection { get; set; }
    public int? RenderSeconds { get; set; }
}
