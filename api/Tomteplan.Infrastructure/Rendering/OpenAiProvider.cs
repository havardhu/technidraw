using System.Net.Http.Headers;
using System.Text.Json;
using Tomteplan.Core;

namespace Tomteplan.Infrastructure.Rendering;

/// <summary>
/// OpenAI's image-edit endpoint: reference images in, one picture out.
/// The user's key is put on the outgoing request and nowhere else.
/// </summary>
public sealed class OpenAiProvider(IHttpClientFactory http, string baseUrl = "https://api.openai.com") : IImageRenderProvider
{
    public const string HttpClientName = "render-openai";

    private static readonly string[] StandardSizes = ["1536x1024", "1024x1536", "1024x1024"];
    // GPT Image 2 takes any size with both sides divisible by 16: offer the common photo shapes (4:3 and 16:9) too,
    // so a render made from a photo can have the same frame as the photo.
    private static readonly string[] FlexibleSizes = [.. StandardSizes, "1536x1152", "1152x1536", "1536x864", "864x1536"];
    private static readonly string[] StandardQualities = ["auto", "low", "medium", "high"];

    public string Id => "openai";
    public string Name => "OpenAI";
    public string KeyHint => "sk-...";
    public string KeyUrl => "platform.openai.com/api-keys";
    public string DefaultModel => "gpt-image-2";

    public IReadOnlyList<RenderModelInfo> Models { get; } =
    [
        new("gpt-image-2", "GPT Image 2", 16, FlexibleSizes, StandardQualities),
        new("gpt-image-2.5-sunburst", "GPT Image 2.5 Sunburst", 16, StandardSizes, StandardQualities),
        new("gpt-image-2.6-sunburst", "GPT Image 2.6 Sunburst", 16, StandardSizes, StandardQualities),
        new("gpt-image-1.5", "GPT Image 1.5", 16, StandardSizes, StandardQualities),
    ];

    private readonly string _base = baseUrl.TrimEnd('/');

    public async Task<KeyCheck> ValidateKeyAsync(string key, CancellationToken ct = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, _base + "/v1/models");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key.Trim());
        using var client = http.CreateClient(HttpClientName);
        try
        {
            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
            if (response.IsSuccessStatusCode) return new KeyCheck(true);
            var body = await response.Content.ReadAsStringAsync(ct);
            return new KeyCheck(false, ErrorMessage(body) ?? $"OpenAI answered {(int)response.StatusCode}.");
        }
        catch (HttpRequestException)
        {
            return new KeyCheck(false, "Could not reach OpenAI to check the key.");
        }
    }

    public async Task<RenderResult> RenderAsync(RenderRequest request, string key, CancellationToken ct = default)
    {
        if (request.Images.Count == 0) throw new RenderProviderException("bad-request", 400, "At least one reference image is needed.");
        var model = Models.FirstOrDefault(m => m.Id == request.Model);
        var limit = model?.MaxReferenceImages ?? 16;

        using var form = new MultipartFormDataContent();
        form.Add(new StringContent(request.Model), "model");
        form.Add(new StringContent(request.Prompt.Length > 32000 ? request.Prompt[..32000] : request.Prompt), "prompt");
        form.Add(new StringContent(string.IsNullOrWhiteSpace(request.Size) ? "1536x1024" : request.Size), "size");
        form.Add(new StringContent("1"), "n");
        if (!string.IsNullOrWhiteSpace(request.Quality) && request.Quality != "auto") form.Add(new StringContent(request.Quality), "quality");
        foreach (var image in request.Images.Take(limit))
        {
            var part = new ByteArrayContent(image.Data);
            part.Headers.ContentType = new MediaTypeHeaderValue(string.IsNullOrWhiteSpace(image.ContentType) ? "image/png" : image.ContentType);
            form.Add(part, "image[]", image.FileName);
        }

        using var message = new HttpRequestMessage(HttpMethod.Post, _base + "/v1/images/edits") { Content = form };
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key.Trim());

        using var client = http.CreateClient(HttpClientName);
        HttpResponseMessage response;
        try
        {
            response = await client.SendAsync(message, ct);
        }
        catch (HttpRequestException)
        {
            throw new RenderProviderException("provider-error", null, "Could not reach OpenAI.");
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new RenderProviderException("provider-error", null, "OpenAI took too long to answer.");
        }

        using (response)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                var status = (int)response.StatusCode;
                var code = status switch { 401 => "invalid-key", 403 => "forbidden", 429 => "rate-limited", 400 => "bad-request", _ => "provider-error" };
                throw new RenderProviderException(code, status, ErrorMessage(body) ?? $"OpenAI answered {status}.");
            }

            var images = new List<RenderedImage>();
            using var doc = JsonDocument.Parse(body);
            var format = doc.RootElement.TryGetProperty("output_format", out var f) && f.ValueKind == JsonValueKind.String ? f.GetString() : "png";
            if (doc.RootElement.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in data.EnumerateArray())
                {
                    if (item.TryGetProperty("b64_json", out var b64) && b64.ValueKind == JsonValueKind.String)
                        images.Add(new RenderedImage(Convert.FromBase64String(b64.GetString()!), "image/" + (format == "jpg" ? "jpeg" : format)));
                }
            }
            if (images.Count == 0) throw new RenderProviderException("provider-error", null, "OpenAI answered without an image.");
            return new RenderResult(images);
        }
    }

    private static string? ErrorMessage(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object &&
                error.TryGetProperty("message", out var message) && message.ValueKind == JsonValueKind.String)
                return message.GetString();
        }
        catch (JsonException)
        {
            // not JSON: fall through
        }
        return null;
    }
}
