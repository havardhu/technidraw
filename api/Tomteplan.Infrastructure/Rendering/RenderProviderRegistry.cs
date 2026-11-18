using Tomteplan.Core;

namespace Tomteplan.Infrastructure.Rendering;

/// <summary>The image providers this API offers. Endpoints ask here; they never name a provider.</summary>
public sealed class RenderProviderRegistry(IEnumerable<IImageRenderProvider> providers)
{
    private readonly List<IImageRenderProvider> _providers = providers.ToList();

    public IReadOnlyList<IImageRenderProvider> All => _providers;

    public IImageRenderProvider? Find(string? id) =>
        _providers.FirstOrDefault(p => string.Equals(p.Id, id, StringComparison.OrdinalIgnoreCase));
}
