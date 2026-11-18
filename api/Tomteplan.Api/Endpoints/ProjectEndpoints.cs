using System.Text.Json;
using Tomteplan.Core;

namespace Tomteplan.Api.Endpoints;

public static class ProjectEndpoints
{
    public static void MapProjectEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/me", async (ICurrentUser current, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            return Results.Ok(new UserDto(user.Id, user.Name, user.Anonymous));
        });

        var projects = app.MapGroup("/api/projects");

        projects.MapGet("", async (ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var list = await store.ListAsync(user.Id, ct);
            return Results.Ok(list.Select(p => p.ToDto()));
        });

        projects.MapPost("", async (CreateProjectRequest body, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            if (body.Document.ValueKind != JsonValueKind.Object) return Mapping.Error(400, "bad-request", "The project document must be a JSON object.");
            var user = await current.GetAsync(ct);
            var project = await store.CreateAsync(user.Id, CleanName(body.Name), body.Document.GetRawText(), ct);
            return Results.Ok(project.ToDto());
        });

        projects.MapGet("{id}", async (string id, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var project = await store.GetAsync(user.Id, id, ct);
            return project is null ? NotFound() : Results.Ok(project.ToDto());
        });

        projects.MapPut("{id}", async (string id, SaveProjectRequest body, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            if (body.Document.ValueKind != JsonValueKind.Object) return Mapping.Error(400, "bad-request", "The project document must be a JSON object.");
            var user = await current.GetAsync(ct);
            var result = await store.SaveAsync(user.Id, id, CleanName(body.Name), body.Document.GetRawText(), body.Version, ct);
            return result.Outcome switch
            {
                SaveOutcome.Saved => Results.Ok(result.Project!.ToDto()),
                SaveOutcome.Conflict => Results.Json(new { error = "conflict", message = "A newer version of this project has been saved.", currentVersion = result.Project!.Version }, statusCode: 409),
                _ => NotFound(),
            };
        });

        projects.MapDelete("{id}", async (string id, ICurrentUser current, IProjectStore store, IBlobStore blobs, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var keys = await store.DeleteAsync(user.Id, id, ct);
            if (keys is null) return NotFound();
            foreach (var key in keys)
            {
                try { await blobs.DeleteAsync(key, ct); }
                catch (Exception) { /* the record is gone; a stray file is harmless */ }
            }
            return Results.NoContent();
        });

        projects.MapGet("{id}/versions", async (string id, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var versions = await store.ListVersionsAsync(user.Id, id, ct);
            return Results.Ok(versions.Select(v => new ProjectVersionDto(v.Version, v.Name, v.SavedAt)));
        });

        projects.MapGet("{id}/versions/{version:int}", async (string id, int version, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var v = await store.GetVersionAsync(user.Id, id, version, ct);
            return v is null ? NotFound() : Results.Ok(new ProjectDto(id, v.Name, v.Version, v.SavedAt, Mapping.ParseDocument(v.DocumentJson)));
        });
    }

    private static IResult NotFound() => Mapping.Error(404, "not-found", "There is no such project.");

    private static string CleanName(string? name)
    {
        var n = (name ?? "").Trim();
        if (n.Length == 0) n = "Tomteplan";
        return n.Length > 300 ? n[..300] : n;
    }
}
