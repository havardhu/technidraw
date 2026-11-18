using System.Diagnostics;
using System.Text.Json;
using Tomteplan.Core;
using Tomteplan.Infrastructure.Rendering;

namespace Tomteplan.Api.Endpoints;

/// <summary>
/// Rendering. The API makes the call to the image service, with the user's own key.
///
/// The key arrives in the X-Provider-Key header, is handed to the provider adapter for that one call, and
/// is gone when the request ends. It is never stored, cached or logged: nothing in this file writes it
/// anywhere, and LogTests proves the header value never reaches a log line.
///
/// A render is one open request, not a background job, because a job would have to keep the key somewhere
/// between steps. While the provider works the response streams one JSON object per line: progress
/// events, then a result or an error.
/// </summary>
public static class RenderEndpoints
{
    public const string KeyHeader = "X-Provider-Key";
    private static readonly TimeSpan ProgressEvery = TimeSpan.FromSeconds(5);
    private static readonly TimeSpan GiveUpAfter = TimeSpan.FromMinutes(5);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void MapRenderEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/render/providers", (RenderProviderRegistry registry) => Results.Ok(registry.All.Select(p => p.ToDto())));

        app.MapPost("/api/render/validate-key", async (ValidateKeyRequest body, HttpContext http, RenderProviderRegistry registry, CancellationToken ct) =>
        {
            var provider = registry.Find(body.Provider);
            if (provider is null) return Mapping.Error(400, "unknown-provider", "There is no such image service.");
            var key = http.Request.Headers[KeyHeader].ToString();
            if (string.IsNullOrWhiteSpace(key)) return Mapping.Error(400, "no-key", "No API key was sent.");
            var check = await provider.ValidateKeyAsync(key, ct);
            return Results.Ok(new ValidateKeyResponse(check.Ok, check.Message));
        });

        app.MapPost("/api/renders", (RequestDelegate)HandleRender);
    }

    private static async Task HandleRender(HttpContext http)
    {
        var services = http.RequestServices;
        var registry = services.GetRequiredService<RenderProviderRegistry>();
        var store = services.GetRequiredService<IProjectStore>();
        var blobs = services.GetRequiredService<IBlobStore>();
        var current = services.GetRequiredService<ICurrentUser>();
        var log = services.GetRequiredService<ILoggerFactory>().CreateLogger("Tomteplan.Render");
        var ct = http.RequestAborted;

        var key = http.Request.Headers[KeyHeader].ToString();
        if (string.IsNullOrWhiteSpace(key)) { await Fail(http, 400, "no-key", "No API key was sent."); return; }
        if (!http.Request.HasFormContentType) { await Fail(http, 400, "bad-request", "Send the render request as multipart form data."); return; }

        var form = await http.Request.ReadFormAsync(ct);
        var provider = registry.Find(form["provider"]);
        if (provider is null) { await Fail(http, 400, "unknown-provider", "There is no such image service."); return; }
        var modelId = form["model"].ToString();
        var model = provider.Models.FirstOrDefault(m => m.Id == modelId) ?? provider.Models.First(m => m.Id == provider.DefaultModel);
        var prompt = form["prompt"].ToString();
        if (string.IsNullOrWhiteSpace(prompt)) { await Fail(http, 400, "bad-request", "The prompt is empty."); return; }

        var user = await current.GetAsync(ct);
        var projectId = form["projectId"].ToString();
        if (!string.IsNullOrEmpty(projectId) && await store.GetAsync(user.Id, projectId, ct) is null) { await Fail(http, 404, "not-found", "There is no such project."); return; }

        var images = new List<ReferenceImage>();
        foreach (var file in form.Files.GetFiles("images").Take(model.MaxReferenceImages))
        {
            if (file.Length > ImageEndpoints.MaxImageBytes) { await Fail(http, 413, "too-large", "A reference image is larger than 25 MB."); return; }
            using var buffer = new MemoryStream();
            await file.CopyToAsync(buffer, ct);
            images.Add(new ReferenceImage(buffer.ToArray(), string.IsNullOrWhiteSpace(file.ContentType) ? "image/png" : file.ContentType, file.FileName));
        }

        var quality = form["quality"].ToString();
        var size = form["size"].ToString();
        var request = new RenderRequest(
            model.Id,
            prompt,
            images,
            model.Sizes.Contains(size) ? size : model.Sizes[0],
            model.Qualities.Contains(quality) ? quality : "auto");
        var direction = ImageEndpoints.Limit(form["direction"].ToString(), 16);

        // from here on the answer is a stream of events
        http.Response.StatusCode = 200;
        http.Response.ContentType = "application/x-ndjson";
        http.Response.Headers.CacheControl = "no-store";
        http.Response.Headers["X-Accel-Buffering"] = "no";
        await http.Response.StartAsync(ct);

        // The provider call is not tied to the browser's connection: if the browser leaves, the render
        // still finishes and is saved to the project, so it is there when the person comes back.
        using var giveUp = new CancellationTokenSource(GiveUpAfter);
        var clock = Stopwatch.StartNew();
        log.LogInformation("Render started: provider {Provider}, model {Model}, {Images} reference images", provider.Id, model.Id, images.Count);
        var work = provider.RenderAsync(request, key, giveUp.Token);
        while (!work.IsCompleted)
        {
            await Task.WhenAny(work, Task.Delay(ProgressEvery, CancellationToken.None));
            if (!work.IsCompleted) await Send(http, new { type = "progress", seconds = (int)clock.Elapsed.TotalSeconds });
        }

        try
        {
            var result = await work;
            var seconds = (int)Math.Round(clock.Elapsed.TotalSeconds);
            var sent = new List<object>();
            foreach (var image in result.Images)
            {
                if (string.IsNullOrEmpty(projectId))
                {
                    // a project that only lives in the browser: hand the picture back, store nothing
                    sent.Add(new { dataUrl = $"data:{image.ContentType};base64,{Convert.ToBase64String(image.Data)}" });
                    continue;
                }
                var id = Guid.NewGuid().ToString("N");
                var record = new ImageRecord
                {
                    Id = id,
                    ProjectId = projectId,
                    OwnerId = user.Id,
                    Kind = "render",
                    Name = $"render-{DateTime.UtcNow:yyyyMMdd-HHmmss}.{Extension(image.ContentType)}",
                    ContentType = image.ContentType,
                    Size = image.Data.LongLength,
                    StorageKey = ImageEndpoints.StorageKey(projectId, id),
                    CreatedAt = DateTime.UtcNow,
                    RenderProvider = provider.Id,
                    RenderModel = model.Id,
                    RenderQuality = request.Quality,
                    RenderDirection = direction,
                    RenderSeconds = seconds,
                };
                using (var stream = new MemoryStream(image.Data))
                    await blobs.PutAsync(record.StorageKey, stream, image.ContentType, CancellationToken.None);
                await store.AddImageAsync(record, CancellationToken.None);
                sent.Add(new { image = record.ToDto() });
            }
            log.LogInformation("Render finished: provider {Provider}, model {Model}, {Seconds} s", provider.Id, model.Id, seconds);
            await Send(http, new { type = "result", images = sent });
        }
        catch (RenderProviderException e)
        {
            log.LogWarning("Render refused by provider {Provider}: {Code} {Status}", provider.Id, e.Code, e.Status);
            await Send(http, new { type = "error", code = e.Code, status = e.Status, message = e.Message });
        }
        catch (OperationCanceledException)
        {
            await Send(http, new { type = "error", code = "provider-error", status = (int?)null, message = "The image service took too long to answer." });
        }
        catch (Exception e)
        {
            // the exception type is enough to investigate; messages from HTTP stacks can echo request details
            log.LogError("Render with provider {Provider} failed: {ErrorType}", provider.Id, e.GetType().Name);
            await Send(http, new { type = "error", code = "provider-error", status = (int?)null, message = "The render failed on the server." });
        }
    }

    private static async Task Fail(HttpContext http, int status, string error, string message)
    {
        http.Response.StatusCode = status;
        await http.Response.WriteAsJsonAsync(new ErrorDto(error, message));
    }

    /// <summary>Writes one event line. A browser that has gone away is not an error: the work carries on.</summary>
    private static async Task Send(HttpContext http, object payload)
    {
        try
        {
            await http.Response.WriteAsync(JsonSerializer.Serialize(payload, Json) + "\n", CancellationToken.None);
            await http.Response.Body.FlushAsync(CancellationToken.None);
        }
        catch (Exception)
        {
            // the connection is closed
        }
    }

    private static string Extension(string contentType) => contentType switch
    {
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        _ => "png",
    };
}
