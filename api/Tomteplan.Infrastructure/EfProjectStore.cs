using Microsoft.EntityFrameworkCore;
using Tomteplan.Core;

namespace Tomteplan.Infrastructure;

public sealed class EfProjectStore(TomteplanDbContext db) : IProjectStore
{
    /// <summary>The planner saves itself after every change, so history keeps one snapshot per quiet period, not one per save.</summary>
    private static readonly TimeSpan SnapshotEvery = TimeSpan.FromMinutes(5);
    private const int KeepSnapshots = 50;

    public async Task<IReadOnlyList<ProjectSummary>> ListAsync(string ownerId, CancellationToken ct = default) =>
        await db.Projects.AsNoTracking()
            .Where(p => p.OwnerId == ownerId)
            .OrderByDescending(p => p.UpdatedAt)
            .Select(p => new ProjectSummary(p.Id, p.Name, p.Version, p.UpdatedAt))
            .ToListAsync(ct);

    public Task<Project?> GetAsync(string ownerId, string id, CancellationToken ct = default) =>
        db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id && p.OwnerId == ownerId, ct);

    public async Task<Project> CreateAsync(string ownerId, string name, string documentJson, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var project = new Project
        {
            Id = Guid.NewGuid().ToString("N"),
            OwnerId = ownerId,
            Name = name,
            DocumentJson = documentJson,
            Version = 1,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Projects.Add(project);
        db.ProjectVersions.Add(new ProjectVersion { ProjectId = project.Id, Version = 1, Name = name, DocumentJson = documentJson, SavedAt = now });
        await db.SaveChangesAsync(ct);
        return project;
    }

    public async Task<SaveResult> SaveAsync(string ownerId, string id, string name, string documentJson, int expectedVersion, CancellationToken ct = default)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id && p.OwnerId == ownerId, ct);
        if (project is null) return new SaveResult(SaveOutcome.NotFound, null);
        if (project.Version != expectedVersion) return new SaveResult(SaveOutcome.Conflict, project);

        var now = DateTime.UtcNow;
        project.Name = name;
        project.DocumentJson = documentJson;
        project.Version = expectedVersion + 1;
        project.UpdatedAt = now;

        var newest = await db.ProjectVersions.AsNoTracking()
            .Where(v => v.ProjectId == id)
            .OrderByDescending(v => v.Version)
            .Select(v => (DateTime?)v.SavedAt)
            .FirstOrDefaultAsync(ct);
        if (newest is null || now - newest.Value >= SnapshotEvery)
            db.ProjectVersions.Add(new ProjectVersion { ProjectId = id, Version = project.Version, Name = name, DocumentJson = documentJson, SavedAt = now });

        await db.SaveChangesAsync(ct);

        var extra = await db.ProjectVersions
            .Where(v => v.ProjectId == id)
            .OrderByDescending(v => v.Version)
            .Skip(KeepSnapshots)
            .ToListAsync(ct);
        if (extra.Count > 0)
        {
            db.ProjectVersions.RemoveRange(extra);
            await db.SaveChangesAsync(ct);
        }
        return new SaveResult(SaveOutcome.Saved, project);
    }

    public async Task<IReadOnlyList<string>?> DeleteAsync(string ownerId, string id, CancellationToken ct = default)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id && p.OwnerId == ownerId, ct);
        if (project is null) return null;
        var images = await db.Images.Where(i => i.ProjectId == id).ToListAsync(ct);
        var versions = await db.ProjectVersions.Where(v => v.ProjectId == id).ToListAsync(ct);
        db.Images.RemoveRange(images);
        db.ProjectVersions.RemoveRange(versions);
        db.Projects.Remove(project);
        await db.SaveChangesAsync(ct);
        return images.Select(i => i.StorageKey).ToList();
    }

    public async Task<IReadOnlyList<ProjectVersionSummary>> ListVersionsAsync(string ownerId, string id, CancellationToken ct = default)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == id && p.OwnerId == ownerId, ct)) return [];
        return await db.ProjectVersions.AsNoTracking()
            .Where(v => v.ProjectId == id)
            .OrderByDescending(v => v.Version)
            .Select(v => new ProjectVersionSummary(v.Version, v.Name, v.SavedAt))
            .ToListAsync(ct);
    }

    public async Task<ProjectVersion?> GetVersionAsync(string ownerId, string id, int version, CancellationToken ct = default)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == id && p.OwnerId == ownerId, ct)) return null;
        return await db.ProjectVersions.AsNoTracking().FirstOrDefaultAsync(v => v.ProjectId == id && v.Version == version, ct);
    }

    public async Task<IReadOnlyList<ImageRecord>> ListImagesAsync(string ownerId, string projectId, CancellationToken ct = default) =>
        await db.Images.AsNoTracking()
            .Where(i => i.ProjectId == projectId && i.OwnerId == ownerId)
            .OrderBy(i => i.CreatedAt)
            .ToListAsync(ct);

    public Task<ImageRecord?> GetImageAsync(string ownerId, string imageId, CancellationToken ct = default) =>
        db.Images.AsNoTracking().FirstOrDefaultAsync(i => i.Id == imageId && i.OwnerId == ownerId, ct);

    public async Task<ImageRecord> AddImageAsync(ImageRecord image, CancellationToken ct = default)
    {
        db.Images.Add(image);
        await db.SaveChangesAsync(ct);
        return image;
    }

    public async Task<ImageRecord?> SetImageNoteAsync(string ownerId, string imageId, string note, CancellationToken ct = default)
    {
        var image = await db.Images.FirstOrDefaultAsync(i => i.Id == imageId && i.OwnerId == ownerId, ct);
        if (image is null) return null;
        image.Note = note;
        await db.SaveChangesAsync(ct);
        return image;
    }

    public async Task<ImageRecord?> DeleteImageAsync(string ownerId, string imageId, CancellationToken ct = default)
    {
        var image = await db.Images.FirstOrDefaultAsync(i => i.Id == imageId && i.OwnerId == ownerId, ct);
        if (image is null) return null;
        db.Images.Remove(image);
        await db.SaveChangesAsync(ct);
        return image;
    }
}
