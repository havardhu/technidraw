using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Tomteplan.Api.Endpoints;
using Tomteplan.Infrastructure;

// Tomteplan API: stores projects and images, and makes the calls to image AI services with the user's
// own key. Everything is configured through environment variables (see docs/configuration.md), so the
// same build runs on localhost and on any host that runs containers.

var builder = WebApplication.CreateBuilder(args);

// hosts tell a container which port to listen on
var port = builder.Configuration["PORT"];
if (!string.IsNullOrWhiteSpace(port)) builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

const long maxBody = 150L * 1024 * 1024; // a render carries up to 16 reference images
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = maxBody);
builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = maxBody);

builder.Services.AddTomteplanInfrastructure(builder.Configuration, builder.Environment.ContentRootPath);

// separate origins: the front end's address(es), comma-separated. Not needed when both share one address.
var origins = (builder.Configuration["CORS_ORIGINS"] ?? "")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
{
    if (origins.Length > 0) p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod();
}));

var app = builder.Build();

// Create the tables on first start. Good for localhost and a first deployment; switch to EF Core
// migrations before the schema has to change under real data (docs/roadmap.md).
if (!string.Equals(app.Configuration["DATABASE_AUTO_CREATE"], "false", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<TomteplanDbContext>().Database.EnsureCreatedAsync();
}

app.UseCors();

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
app.MapProjectEndpoints();
app.MapImageEndpoints();
app.MapRenderEndpoints();

// Optional single-address hosting: when the built front end has been copied to wwwroot, serve it too.
if (Directory.Exists(Path.Combine(app.Environment.ContentRootPath, "wwwroot")))
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
    app.MapFallbackToFile("index.html");
}

app.Run();

public partial class Program
{
}
