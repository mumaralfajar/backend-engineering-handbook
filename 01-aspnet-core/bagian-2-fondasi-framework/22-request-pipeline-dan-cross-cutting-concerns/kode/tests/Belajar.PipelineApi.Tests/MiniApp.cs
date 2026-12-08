// File: tests/Belajar.PipelineApi.Tests/MiniApp.cs
using System.Collections.Concurrent;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Logging;

namespace Belajar.PipelineApi.Tests;

// Aplikasi kecil di atas TestServer untuk membuktikan perilaku framework satu per satu.
public static class MiniApp
{
    public static async Task<WebApplication> StartAsync(
        Action<WebApplicationBuilder> services,
        Action<WebApplication> pipeline)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            ApplicationName = typeof(MiniApp).Assembly.GetName().Name,
            EnvironmentName = "Production"
        });
        builder.WebHost.UseTestServer();
        builder.Logging.ClearProviders();
        services(builder);

        var app = builder.Build();
        pipeline(app);
        await app.StartAsync();
        return app;
    }
}

public sealed class ListLoggerProvider : ILoggerProvider
{
    public ConcurrentQueue<(string Category, string Message)> Entries { get; } = new();

    public ILogger CreateLogger(string categoryName) => new ListLogger(categoryName, Entries);

    public void Dispose() { }

    private sealed class ListLogger(
        string category,
        ConcurrentQueue<(string, string)> entries) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Information;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel))
            {
                entries.Enqueue((category, formatter(state, exception)));
            }
        }
    }
}
