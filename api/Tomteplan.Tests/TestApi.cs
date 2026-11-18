using System.Collections.Concurrent;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Logging;

namespace Tomteplan.Tests;

/// <summary>
/// The real API, started in memory against a throw-away SQLite file and image folder, with the fake
/// image provider switched on. Every log line the API writes is collected in <see cref="Logs"/>.
/// </summary>
public sealed class TestApi : WebApplicationFactory<Program>
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "tomteplan-tests-" + Guid.NewGuid().ToString("N"));

    public ConcurrentQueue<string> Logs { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        Directory.CreateDirectory(_dir);
        builder.UseEnvironment("Development");
        builder.UseSetting("DATA_DIR", _dir);
        builder.UseSetting("DATABASE_PROVIDER", "sqlite");
        builder.UseSetting("BLOB_PROVIDER", "file");
        builder.UseSetting("RENDER_ENABLE_FAKE", "true");
        builder.ConfigureLogging(logging =>
        {
            // collect everything, down to Trace, whatever appsettings says for other log outputs
            logging.SetMinimumLevel(LogLevel.Trace);
            logging.AddFilter<CollectingLoggerProvider>(null, LogLevel.Trace);
            logging.AddProvider(new CollectingLoggerProvider(Logs));
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        try { if (Directory.Exists(_dir)) Directory.Delete(_dir, recursive: true); }
        catch (IOException) { /* SQLite may still hold the file for a moment */ }
    }
}

internal sealed class CollectingLoggerProvider(ConcurrentQueue<string> sink) : ILoggerProvider
{
    public ILogger CreateLogger(string categoryName) => new CollectingLogger(sink);
    public void Dispose() { }
}

internal sealed class CollectingLogger(ConcurrentQueue<string> sink) : ILogger
{
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;

    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        sink.Enqueue(formatter(state, exception) + " " + exception);
    }
}
