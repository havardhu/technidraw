namespace Tomteplan.Core;

public sealed record ProjectSummary(string Id, string Name, int Version, DateTime UpdatedAt);
public sealed record ProjectVersionSummary(int Version, string Name, DateTime SavedAt);

public enum SaveOutcome { Saved, NotFound, Conflict }

/// <param name="Project">The project after the save, or as it stands when the save was refused.</param>
public sealed record SaveResult(SaveOutcome Outcome, Project? Project);

/// <summary>Projects, their history and their image records. Every call is scoped to an owner.</summary>
public interface IProjectStore
{
    Task<IReadOnlyList<ProjectSummary>> ListAsync(string ownerId, CancellationToken ct = default);
    Task<Project?> GetAsync(string ownerId, string id, CancellationToken ct = default);
    Task<Project> CreateAsync(string ownerId, string name, string documentJson, CancellationToken ct = default);

    /// <summary>Saves only when <paramref name="expectedVersion"/> is the stored version, so two open tabs cannot overwrite each other silently.</summary>
    Task<SaveResult> SaveAsync(string ownerId, string id, string name, string documentJson, int expectedVersion, CancellationToken ct = default);

    /// <summary>Deletes the project with its history and image records. Returns the storage keys of its images, for the caller to remove from the blob store; null when there was no such project.</summary>
    Task<IReadOnlyList<string>?> DeleteAsync(string ownerId, string id, CancellationToken ct = default);

    Task<IReadOnlyList<ProjectVersionSummary>> ListVersionsAsync(string ownerId, string id, CancellationToken ct = default);
    Task<ProjectVersion?> GetVersionAsync(string ownerId, string id, int version, CancellationToken ct = default);

    Task<IReadOnlyList<ImageRecord>> ListImagesAsync(string ownerId, string projectId, CancellationToken ct = default);
    Task<ImageRecord?> GetImageAsync(string ownerId, string imageId, CancellationToken ct = default);
    Task<ImageRecord> AddImageAsync(ImageRecord image, CancellationToken ct = default);
    Task<ImageRecord?> SetImageNoteAsync(string ownerId, string imageId, string note, CancellationToken ct = default);
    Task<ImageRecord?> DeleteImageAsync(string ownerId, string imageId, CancellationToken ct = default);
}

/// <summary>Where image bytes live: a folder on localhost, an S3-compatible bucket when hosted.</summary>
public interface IBlobStore
{
    Task PutAsync(string key, Stream content, string contentType, CancellationToken ct = default);
    /// <summary>Null when there is nothing stored under the key.</summary>
    Task<Stream?> OpenReadAsync(string key, CancellationToken ct = default);
    Task DeleteAsync(string key, CancellationToken ct = default);
}

/// <summary>
/// Answers "who is calling". Today the answer is always the built-in anonymous user. Adding real accounts
/// means replacing the implementation with one that reads a sign-in token; nothing else changes.
/// </summary>
public interface ICurrentUser
{
    Task<User> GetAsync(CancellationToken ct = default);
}
