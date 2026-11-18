using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Tomteplan.Tests;

public sealed class ApiTests : IClassFixture<TestApi>
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    // a 1 × 1 PNG
    private static readonly byte[] Png = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");

    private readonly TestApi _api;
    private readonly HttpClient _client;

    public ApiTests(TestApi api)
    {
        _api = api;
        _client = api.CreateClient();
    }

    private static object Plan(string name, int items = 0) => new { name, document = new { name, items = new object[items], grid = 10 } };

    private async Task<JsonElement> CreateProject(string name)
    {
        var response = await _client.PostAsJsonAsync("/api/projects", Plan(name));
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>(Web);
    }

    private static MultipartFormDataContent ImageForm(string? id = null, string kind = "", string note = "")
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(Png);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(file, "file", "photo.png");
        if (id is not null) form.Add(new StringContent(id), "id");
        form.Add(new StringContent(kind), "kind");
        form.Add(new StringContent("photo.png"), "name");
        form.Add(new StringContent(note), "note");
        return form;
    }

    [Fact]
    public async Task Health_answers_ok()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>("/api/health", Web);
        Assert.Equal("ok", body.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Everyone_is_the_anonymous_user_for_now()
    {
        var me = await _client.GetFromJsonAsync<JsonElement>("/api/me", Web);
        Assert.Equal("anonymous", me.GetProperty("id").GetString());
        Assert.True(me.GetProperty("anonymous").GetBoolean());
    }

    [Fact]
    public async Task A_project_is_created_read_back_and_listed()
    {
        var created = await CreateProject("Hytte");
        var id = created.GetProperty("id").GetString()!;
        Assert.Equal(1, created.GetProperty("version").GetInt32());

        var read = await _client.GetFromJsonAsync<JsonElement>($"/api/projects/{id}", Web);
        Assert.Equal("Hytte", read.GetProperty("name").GetString());
        Assert.Equal(10, read.GetProperty("document").GetProperty("grid").GetInt32());

        var list = await _client.GetFromJsonAsync<JsonElement>("/api/projects", Web);
        Assert.Contains(list.EnumerateArray(), p => p.GetProperty("id").GetString() == id);
    }

    [Fact]
    public async Task Saving_needs_the_current_version_so_tabs_cannot_overwrite_each_other()
    {
        var id = (await CreateProject("Shared")).GetProperty("id").GetString()!;

        var first = await _client.PutAsJsonAsync($"/api/projects/{id}", new { name = "Shared", document = new { name = "Shared", items = new object[1] }, version = 1 });
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(2, (await first.Content.ReadFromJsonAsync<JsonElement>(Web)).GetProperty("version").GetInt32());

        // a second tab still holds version 1
        var stale = await _client.PutAsJsonAsync($"/api/projects/{id}", new { name = "Shared", document = new { name = "Shared", items = new object[5] }, version = 1 });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        var conflict = await stale.Content.ReadFromJsonAsync<JsonElement>(Web);
        Assert.Equal("conflict", conflict.GetProperty("error").GetString());
        Assert.Equal(2, conflict.GetProperty("currentVersion").GetInt32());

        var read = await _client.GetFromJsonAsync<JsonElement>($"/api/projects/{id}", Web);
        Assert.Equal(1, read.GetProperty("document").GetProperty("items").GetArrayLength());
    }

    [Fact]
    public async Task The_first_version_is_kept_in_history()
    {
        var id = (await CreateProject("History")).GetProperty("id").GetString()!;
        var versions = await _client.GetFromJsonAsync<JsonElement>($"/api/projects/{id}/versions", Web);
        Assert.Equal(1, versions.GetArrayLength());
        var v1 = await _client.GetFromJsonAsync<JsonElement>($"/api/projects/{id}/versions/1", Web);
        Assert.Equal("History", v1.GetProperty("document").GetProperty("name").GetString());
    }

    [Fact]
    public async Task An_image_is_stored_with_its_project_under_the_id_the_browser_chose()
    {
        var id = (await CreateProject("Photos")).GetProperty("id").GetString()!;

        var upload = await _client.PostAsync($"/api/projects/{id}/images", ImageForm(id: "ph_browser-1", note: "from the south"));
        upload.EnsureSuccessStatusCode();
        var image = await upload.Content.ReadFromJsonAsync<JsonElement>(Web);
        Assert.Equal("ph_browser-1", image.GetProperty("id").GetString());

        var list = await _client.GetFromJsonAsync<JsonElement>($"/api/projects/{id}/images", Web);
        Assert.Equal(1, list.GetArrayLength());
        Assert.Equal("from the south", list[0].GetProperty("note").GetString());

        var bytes = await _client.GetByteArrayAsync("/api/images/ph_browser-1");
        Assert.Equal(Png, bytes);

        var patch = await _client.PatchAsJsonAsync("/api/images/ph_browser-1", new { note = "from the west" });
        Assert.Equal("from the west", (await patch.Content.ReadFromJsonAsync<JsonElement>(Web)).GetProperty("note").GetString());

        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync("/api/images/ph_browser-1")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/images/ph_browser-1")).StatusCode);
    }

    [Fact]
    public async Task Deleting_a_project_removes_its_images()
    {
        var id = (await CreateProject("Gone")).GetProperty("id").GetString()!;
        (await _client.PostAsync($"/api/projects/{id}/images", ImageForm(id: "gone-1"))).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/projects/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/projects/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/images/gone-1")).StatusCode);
    }

    [Fact]
    public async Task Things_other_than_images_are_refused()
    {
        var id = (await CreateProject("Strict")).GetProperty("id").GetString()!;
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent("not an image"u8.ToArray());
        file.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
        form.Add(file, "file", "notes.txt");
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsync($"/api/projects/{id}/images", form)).StatusCode);
    }
}
