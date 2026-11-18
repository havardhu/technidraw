using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http;
using Tomteplan.Core;
using Tomteplan.Infrastructure.Rendering;

namespace Tomteplan.Infrastructure;

/// <summary>
/// Chooses the implementations from settings, so localhost and hosted run the same code:
///   DATABASE_PROVIDER = sqlite (default) | postgres      DATABASE_URL = connection string or postgres:// address
///   BLOB_PROVIDER     = file (default)   | s3            BLOB_PATH, or BLOB_S3_BUCKET / _ENDPOINT / _REGION / _ACCESS_KEY / _SECRET_KEY
///   RENDER_ENABLE_FAKE = true to add the no-cost fake image provider
/// </summary>
public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddTomteplanInfrastructure(this IServiceCollection services, IConfiguration config, string contentRoot)
    {
        var dataDir = Path.GetFullPath(config["DATA_DIR"] ?? Path.Combine(contentRoot, "data"));

        // ---- database
        var dbProvider = (config["DATABASE_PROVIDER"] ?? "sqlite").Trim().ToLowerInvariant();
        var dbUrl = config["DATABASE_URL"];
        services.AddDbContext<TomteplanDbContext>(options =>
        {
            if (dbProvider is "postgres" or "postgresql")
            {
                if (string.IsNullOrWhiteSpace(dbUrl)) throw new InvalidOperationException("DATABASE_URL is required when DATABASE_PROVIDER=postgres.");
                options.UseNpgsql(PostgresConnectionString(dbUrl));
            }
            else
            {
                if (string.IsNullOrWhiteSpace(dbUrl))
                {
                    Directory.CreateDirectory(dataDir);
                    dbUrl = "Data Source=" + Path.Combine(dataDir, "tomteplan.db");
                }
                options.UseSqlite(dbUrl);
            }
        });
        services.AddScoped<IProjectStore, EfProjectStore>();
        services.AddScoped<ICurrentUser, AnonymousCurrentUser>();

        // ---- image bytes
        var blobProvider = (config["BLOB_PROVIDER"] ?? "file").Trim().ToLowerInvariant();
        if (blobProvider == "s3")
        {
            var bucket = config["BLOB_S3_BUCKET"];
            if (string.IsNullOrWhiteSpace(bucket)) throw new InvalidOperationException("BLOB_S3_BUCKET is required when BLOB_PROVIDER=s3.");
            var s3 = new S3Options(bucket, config["BLOB_S3_ENDPOINT"], config["BLOB_S3_REGION"], config["BLOB_S3_ACCESS_KEY"], config["BLOB_S3_SECRET_KEY"]);
            services.AddSingleton<IBlobStore>(_ => new S3BlobStore(s3));
        }
        else
        {
            var path = config["BLOB_PATH"] ?? Path.Combine(dataDir, "images");
            services.AddSingleton<IBlobStore>(_ => new FileBlobStore(path));
        }

        // ---- image providers. Outgoing requests carry the user's key, so their HTTP clients log nothing at all.
        services.AddHttpClient(OpenAiProvider.HttpClientName, c => c.Timeout = TimeSpan.FromMinutes(5)).RemoveAllLoggers();
        var openAiBase = config["RENDER_OPENAI_BASE_URL"] ?? "https://api.openai.com";
        services.AddSingleton<IImageRenderProvider>(sp => new OpenAiProvider(sp.GetRequiredService<IHttpClientFactory>(), openAiBase));
        if (string.Equals(config["RENDER_ENABLE_FAKE"], "true", StringComparison.OrdinalIgnoreCase))
            services.AddSingleton<IImageRenderProvider, FakeProvider>();
        services.AddSingleton<RenderProviderRegistry>();

        return services;
    }

    /// <summary>Hosts hand out postgres://user:password@host:port/database; Npgsql wants key=value pairs.</summary>
    public static string PostgresConnectionString(string url)
    {
        if (!url.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) && !url.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)) return url;
        var uri = new Uri(url);
        var userInfo = uri.UserInfo.Split(':', 2);
        var parts = new List<string>
        {
            "Host=" + uri.Host,
            "Port=" + (uri.Port > 0 ? uri.Port : 5432),
            "Database=" + Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            "Username=" + Uri.UnescapeDataString(userInfo[0]),
        };
        if (userInfo.Length > 1) parts.Add("Password=" + Uri.UnescapeDataString(userInfo[1]));
        var query = uri.Query.TrimStart('?');
        if (query.Contains("sslmode=require", StringComparison.OrdinalIgnoreCase)) parts.Add("SSL Mode=Require");
        if (query.Contains("sslmode=disable", StringComparison.OrdinalIgnoreCase)) parts.Add("SSL Mode=Disable");
        return string.Join(';', parts);
    }
}
