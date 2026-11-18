using System.Text.Json;
using Tomteplan.Core;

namespace Tomteplan.Api;

// Shapes exchanged with the front end. Kept in step with web/src/api/types.ts.

public sealed record UserDto(string Id, string Name, bool Anonymous);

public sealed record ProjectSummaryDto(string Id, string Name, int Version, DateTime UpdatedAt);
public sealed record ProjectDto(string Id, string Name, int Version, DateTime UpdatedAt, JsonElement Document);
public sealed record ProjectVersionDto(int Version, string Name, DateTime SavedAt);
public sealed record CreateProjectRequest(string? Name, JsonElement Document);
public sealed record SaveProjectRequest(string? Name, JsonElement Document, int Version);

public sealed record RenderDetailsDto(string Provider, string Model, string? Quality, string? Direction, int? Seconds);
public sealed record ImageDto(string Id, string ProjectId, string Kind, string Name, string Note, string ContentType, long Size, DateTime CreatedAt, RenderDetailsDto? Render);
public sealed record UpdateImageRequest(string? Note);

public sealed record RenderModelDto(string Id, string Name, int MaxReferenceImages, IReadOnlyList<string> Sizes, IReadOnlyList<string> Qualities, string? CostHint);
public sealed record RenderProviderDto(string Id, string Name, string KeyHint, string KeyUrl, string DefaultModel, IReadOnlyList<RenderModelDto> Models);
public sealed record ValidateKeyRequest(string? Provider);
public sealed record ValidateKeyResponse(bool Ok, string? Message);

public sealed record ErrorDto(string Error, string Message);

public static class Mapping
{
    public static JsonElement ParseDocument(string json)
    {
        using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
        return doc.RootElement.Clone();
    }

    public static ProjectDto ToDto(this Project p) => new(p.Id, p.Name, p.Version, p.UpdatedAt, ParseDocument(p.DocumentJson));
    public static ProjectSummaryDto ToDto(this ProjectSummary p) => new(p.Id, p.Name, p.Version, p.UpdatedAt);

    public static ImageDto ToDto(this ImageRecord i) => new(
        i.Id, i.ProjectId, i.Kind, i.Name, i.Note, i.ContentType, i.Size, i.CreatedAt,
        i.RenderProvider is null ? null : new RenderDetailsDto(i.RenderProvider, i.RenderModel ?? "", i.RenderQuality, i.RenderDirection, i.RenderSeconds));

    public static RenderProviderDto ToDto(this IImageRenderProvider p) => new(
        p.Id, p.Name, p.KeyHint, p.KeyUrl, p.DefaultModel,
        p.Models.Select(m => new RenderModelDto(m.Id, m.Name, m.MaxReferenceImages, m.Sizes, m.Qualities, m.CostHint)).ToList());

    public static IResult Error(int status, string error, string message) => Results.Json(new ErrorDto(error, message), statusCode: status);
}
