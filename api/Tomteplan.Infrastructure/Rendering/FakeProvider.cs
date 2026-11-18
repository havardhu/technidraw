using Tomteplan.Core;

namespace Tomteplan.Infrastructure.Rendering;

/// <summary>
/// A provider that calls nobody and hands back the first reference image. It is switched on with
/// RENDER_ENABLE_FAKE=true (development and tests) to try the whole render flow without spending money,
/// and it shows what a second adapter looks like.
/// </summary>
public sealed class FakeProvider : IImageRenderProvider
{
    // a 1 × 1 grey PNG, used when no reference image was sent
    private static readonly byte[] Pixel = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");

    public string Id => "fake";
    public string Name => "Fake (no cost)";
    public string KeyHint => "any text";
    public string KeyUrl => "";
    public string DefaultModel => "echo";

    public IReadOnlyList<RenderModelInfo> Models { get; } =
    [
        new("echo", "Echo: returns the 3D image", 3, ["1536x1024"], ["auto"], "No cost. Returns the first image you send."),
    ];

    public Task<KeyCheck> ValidateKeyAsync(string key, CancellationToken ct = default) =>
        Task.FromResult(key.Trim() == "bad" ? new KeyCheck(false, "The fake provider rejects the key \"bad\".") : new KeyCheck(true));

    public async Task<RenderResult> RenderAsync(RenderRequest request, string key, CancellationToken ct = default)
    {
        if (key.Trim() == "bad") throw new RenderProviderException("invalid-key", 401, "The fake provider rejects the key \"bad\".");
        await Task.Delay(TimeSpan.FromMilliseconds(300), ct);
        var first = request.Images.FirstOrDefault();
        return new RenderResult([first is null ? new RenderedImage(Pixel, "image/png") : new RenderedImage(first.Data, first.ContentType)]);
    }
}
