using System.Text.RegularExpressions;
using Tomteplan.Core;

namespace Tomteplan.Api.Endpoints;

public static partial class ImageEndpoints
{
    public const long MaxImageBytes = 25 * 1024 * 1024;

    [GeneratedRegex("^[A-Za-z0-9_-]{1,64}$")]
    private static partial Regex SafeId();

    public static string StorageKey(string projectId, string imageId) => $"{projectId}/{imageId}";

    public static void MapImageEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/projects/{id}/images", async (string id, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var images = await store.ListImagesAsync(user.Id, id, ct);
            return Results.Ok(images.Select(i => i.ToDto()));
        });

        // The form is read by hand (not bound), so this stays a plain upload endpoint for any client.
        app.MapPost("/api/projects/{id}/images", async (string id, HttpContext http, ICurrentUser current, IProjectStore store, IBlobStore blobs, CancellationToken ct) =>
        {
            if (!http.Request.HasFormContentType) return Mapping.Error(400, "bad-request", "Send the image as multipart form data.");
            var user = await current.GetAsync(ct);
            if (await store.GetAsync(user.Id, id, ct) is null) return Mapping.Error(404, "not-found", "There is no such project.");

            var form = await http.Request.ReadFormAsync(ct);
            var file = form.Files.GetFile("file");
            if (file is null || file.Length == 0) return Mapping.Error(400, "bad-request", "No image was sent.");
            if (file.Length > MaxImageBytes) return Mapping.Error(413, "too-large", "The image is larger than 25 MB.");
            var contentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType;
            if (!contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase)) return Mapping.Error(400, "bad-request", "Only images can be stored.");

            // the browser may name the image itself, so document pages that already point at it keep working
            var imageId = form["id"].ToString();
            if (string.IsNullOrEmpty(imageId)) imageId = Guid.NewGuid().ToString("N");
            if (!SafeId().IsMatch(imageId)) return Mapping.Error(400, "bad-request", "The image id may only hold letters, digits, - and _.");
            var existing = await store.GetImageAsync(user.Id, imageId, ct);
            if (existing is not null)
                return existing.ProjectId == id ? Results.Ok(existing.ToDto()) : Mapping.Error(409, "conflict", "That image id is already in use.");

            var record = new ImageRecord
            {
                Id = imageId,
                ProjectId = id,
                OwnerId = user.Id,
                Kind = Limit(form["kind"].ToString(), 32),
                Name = Limit(string.IsNullOrWhiteSpace(form["name"]) ? file.FileName : form["name"].ToString(), 300),
                Note = Limit(form["note"].ToString(), 2000),
                ContentType = contentType,
                Size = file.Length,
                StorageKey = StorageKey(id, imageId),
                CreatedAt = DateTime.UtcNow,
            };
            await using (var stream = file.OpenReadStream())
                await blobs.PutAsync(record.StorageKey, stream, contentType, ct);
            await store.AddImageAsync(record, ct);
            return Results.Ok(record.ToDto());
        });

        app.MapGet("/api/images/{id}", async (string id, HttpContext http, ICurrentUser current, IProjectStore store, IBlobStore blobs, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var image = await store.GetImageAsync(user.Id, id, ct);
            if (image is null) return Mapping.Error(404, "not-found", "There is no such image.");
            var stream = await blobs.OpenReadAsync(image.StorageKey, ct);
            if (stream is null) return Mapping.Error(404, "not-found", "The image file is missing.");
            // an image never changes once stored
            http.Response.Headers.CacheControl = "private, max-age=31536000, immutable";
            return Results.Stream(stream, image.ContentType);
        });

        app.MapMethods("/api/images/{id}", ["PATCH"], async (string id, UpdateImageRequest body, ICurrentUser current, IProjectStore store, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var image = await store.SetImageNoteAsync(user.Id, id, Limit(body.Note ?? "", 2000), ct);
            return image is null ? Mapping.Error(404, "not-found", "There is no such image.") : Results.Ok(image.ToDto());
        });

        app.MapDelete("/api/images/{id}", async (string id, ICurrentUser current, IProjectStore store, IBlobStore blobs, CancellationToken ct) =>
        {
            var user = await current.GetAsync(ct);
            var image = await store.DeleteImageAsync(user.Id, id, ct);
            if (image is null) return Mapping.Error(404, "not-found", "There is no such image.");
            try { await blobs.DeleteAsync(image.StorageKey, ct); }
            catch (Exception) { /* the record is gone; a stray file is harmless */ }
            return Results.NoContent();
        });
    }

    internal static string Limit(string value, int max) => value.Length > max ? value[..max] : value;
}
