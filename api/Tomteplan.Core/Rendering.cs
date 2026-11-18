namespace Tomteplan.Core;

/// <summary>One model a provider offers, with the limits the front end and the adapter both respect.</summary>
public sealed record RenderModelInfo(
    string Id,
    string Name,
    int MaxReferenceImages,
    IReadOnlyList<string> Sizes,
    IReadOnlyList<string> Qualities,
    string? CostHint = null);

public sealed record ReferenceImage(byte[] Data, string ContentType, string FileName);

/// <summary>
/// A render request in provider-neutral terms. The reference images are in order: the 3D base image,
/// the plan, then photos. An adapter translates this to its own API and trims it to the model's limits.
/// </summary>
public sealed record RenderRequest(
    string Model,
    string Prompt,
    IReadOnlyList<ReferenceImage> Images,
    string Size,
    string Quality);

public sealed record RenderedImage(byte[] Data, string ContentType);
public sealed record RenderResult(IReadOnlyList<RenderedImage> Images);
public sealed record KeyCheck(bool Ok, string? Message = null);

/// <summary>A failure the person can act on. <see cref="Code"/> is one of: invalid-key, forbidden, rate-limited, bad-request, provider-error.</summary>
public sealed class RenderProviderException(string code, int? status, string message) : Exception(message)
{
    public string Code { get; } = code;
    public int? Status { get; } = status;
}

/// <summary>
/// An image AI service. Adding one (OpenRouter, say) is one class registered at start-up; endpoints and
/// the front end read the list of providers and need no change.
///
/// The key belongs to the user. It arrives with the request, is passed to these methods, and must not be
/// stored, cached or logged by an implementation.
/// </summary>
public interface IImageRenderProvider
{
    string Id { get; }
    string Name { get; }
    /// <summary>What a key looks like, shown as the placeholder of the key field ("sk-...").</summary>
    string KeyHint { get; }
    /// <summary>Where the person creates a key.</summary>
    string KeyUrl { get; }
    string DefaultModel { get; }
    IReadOnlyList<RenderModelInfo> Models { get; }

    Task<KeyCheck> ValidateKeyAsync(string key, CancellationToken ct = default);
    Task<RenderResult> RenderAsync(RenderRequest request, string key, CancellationToken ct = default);
}
