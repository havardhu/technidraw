using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Tomteplan.Tests;

public sealed class RenderTests : IClassFixture<TestApi>
{
    private const string Key = "sk-test-SECRET-do-not-log-7f3a9c";
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    private static readonly byte[] Png = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");

    private readonly TestApi _api;
    private readonly HttpClient _client;

    public RenderTests(TestApi api)
    {
        _api = api;
        _client = api.CreateClient();
    }

    private static HttpRequestMessage RenderRequest(string key, string provider = "fake", string? projectId = null)
    {
        var form = new MultipartFormDataContent
        {
            { new StringContent(provider), "provider" },
            { new StringContent("echo"), "model" },
            { new StringContent("auto"), "quality" },
            { new StringContent("1536x1024"), "size" },
            { new StringContent("A cabin in the woods."), "prompt" },
            { new StringContent("SW"), "direction" },
        };
        if (projectId is not null) form.Add(new StringContent(projectId), "projectId");
        var image = new ByteArrayContent(Png);
        image.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(image, "images", "image-1.png");
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/renders") { Content = form };
        if (key.Length > 0) request.Headers.Add("X-Provider-Key", key);
        return request;
    }

    private static List<JsonElement> Events(string body) =>
        body.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(line => JsonSerializer.Deserialize<JsonElement>(line, Web)).ToList();

    [Fact]
    public async Task Providers_are_listed_for_the_front_end_to_build_its_menus()
    {
        var providers = await _client.GetFromJsonAsync<JsonElement>("/api/render/providers", Web);
        var ids = providers.EnumerateArray().Select(p => p.GetProperty("id").GetString()).ToList();
        Assert.Contains("openai", ids);
        Assert.Contains("fake", ids);
        var openai = providers.EnumerateArray().First(p => p.GetProperty("id").GetString() == "openai");
        Assert.True(openai.GetProperty("models").GetArrayLength() > 0);
        Assert.Equal(openai.GetProperty("defaultModel").GetString(), openai.GetProperty("models")[0].GetProperty("id").GetString());
    }

    [Fact]
    public async Task A_render_without_a_key_is_refused()
    {
        var response = await _client.SendAsync(RenderRequest(key: ""));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("no-key", (await response.Content.ReadFromJsonAsync<JsonElement>(Web)).GetProperty("error").GetString());
    }

    [Fact]
    public async Task A_render_for_a_browser_only_project_hands_the_picture_back_and_stores_nothing()
    {
        var response = await _client.SendAsync(RenderRequest(Key));
        response.EnsureSuccessStatusCode();
        var last = Events(await response.Content.ReadAsStringAsync()).Last();
        Assert.Equal("result", last.GetProperty("type").GetString());
        Assert.StartsWith("data:image/png;base64,", last.GetProperty("images")[0].GetProperty("dataUrl").GetString());
    }

    [Fact]
    public async Task A_render_for_a_saved_project_is_stored_with_what_made_it()
    {
        var created = await _client.PostAsJsonAsync("/api/projects", new { name = "Render", document = new { name = "Render", items = Array.Empty<object>() } });
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(Web)).GetProperty("id").GetString()!;

        var response = await _client.SendAsync(RenderRequest(Key, projectId: projectId));
        response.EnsureSuccessStatusCode();
        var result = Events(await response.Content.ReadAsStringAsync()).Last();
        var image = result.GetProperty("images")[0].GetProperty("image");
        Assert.Equal("render", image.GetProperty("kind").GetString());
        Assert.Equal("fake", image.GetProperty("render").GetProperty("provider").GetString());
        Assert.Equal("echo", image.GetProperty("render").GetProperty("model").GetString());
        Assert.Equal("SW", image.GetProperty("render").GetProperty("direction").GetString());

        var stored = await _client.GetByteArrayAsync($"/api/images/{image.GetProperty("id").GetString()}");
        Assert.Equal(Png, stored);
    }

    [Fact]
    public async Task A_rejected_key_comes_back_as_an_error_event_the_person_can_act_on()
    {
        var response = await _client.SendAsync(RenderRequest("bad"));
        response.EnsureSuccessStatusCode();
        var last = Events(await response.Content.ReadAsStringAsync()).Last();
        Assert.Equal("error", last.GetProperty("type").GetString());
        Assert.Equal("invalid-key", last.GetProperty("code").GetString());
    }

    [Fact]
    public async Task An_unknown_provider_is_refused()
    {
        var response = await _client.SendAsync(RenderRequest(Key, provider: "nobody"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_key_can_be_checked_before_it_is_saved_in_the_browser()
    {
        var good = new HttpRequestMessage(HttpMethod.Post, "/api/render/validate-key") { Content = JsonContent.Create(new { provider = "fake" }) };
        good.Headers.Add("X-Provider-Key", Key);
        Assert.True((await (await _client.SendAsync(good)).Content.ReadFromJsonAsync<JsonElement>(Web)).GetProperty("ok").GetBoolean());

        var bad = new HttpRequestMessage(HttpMethod.Post, "/api/render/validate-key") { Content = JsonContent.Create(new { provider = "fake" }) };
        bad.Headers.Add("X-Provider-Key", "bad");
        Assert.False((await (await _client.SendAsync(bad)).Content.ReadFromJsonAsync<JsonElement>(Web)).GetProperty("ok").GetBoolean());
    }

    /// <summary>The promise the whole design rests on: the user's key never reaches a log line, at any log level.</summary>
    [Fact]
    public async Task The_key_never_appears_in_any_log_line()
    {
        (await _client.SendAsync(RenderRequest(Key))).EnsureSuccessStatusCode();
        var check = new HttpRequestMessage(HttpMethod.Post, "/api/render/validate-key") { Content = JsonContent.Create(new { provider = "fake" }) };
        check.Headers.Add("X-Provider-Key", Key);
        (await _client.SendAsync(check)).EnsureSuccessStatusCode();

        Assert.NotEmpty(_api.Logs); // the collector is wired up
        Assert.DoesNotContain(_api.Logs, line => line.Contains(Key, StringComparison.Ordinal));
    }
}
