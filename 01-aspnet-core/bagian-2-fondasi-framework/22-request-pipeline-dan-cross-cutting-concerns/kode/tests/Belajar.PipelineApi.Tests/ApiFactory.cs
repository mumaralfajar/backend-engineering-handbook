// File: tests/Belajar.PipelineApi.Tests/ApiFactory.cs
using System.Collections.Concurrent;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using Serilog.Events;

namespace Belajar.PipelineApi.Tests;

// Sink in-memory agar test bisa memeriksa property log, bukan teks konsol.
public sealed class CollectingSink : ILogEventSink
{
    private readonly ConcurrentQueue<LogEvent> _events = new();

    public IReadOnlyList<LogEvent> Events => [.. _events];

    public void Emit(LogEvent logEvent) => _events.Enqueue(logEvent);

    public IReadOnlyList<LogEvent> ForCorrelationId(string correlationId) =>
        [.. _events.Where(e => e.Text("CorrelationId") == correlationId)];
}

public static class LogEventExtensions
{
    public static string? Text(this LogEvent logEvent, string property) =>
        logEvent.Properties.TryGetValue(property, out var value) && value is ScalarValue scalar
            ? scalar.Value?.ToString()
            : null;

    // Semua yang akan tertulis ke log: pesan, property, dan exception.
    // String diambil apa adanya: ToString() meng-escape tanda kutip, sehingga
    // pencarian nilai yang memuat kutip tidak akan pernah cocok.
    public static string Everything(this LogEvent logEvent) =>
        string.Join(' ', logEvent.Properties.Values
            .Select(v => v is ScalarValue { Value: string text } ? text : v.ToString())
            .Prepend(logEvent.RenderMessage())
            .Append(logEvent.Exception?.ToString() ?? ""));
}

public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public CollectingSink Sink { get; } = new();

    public Action<IServiceCollection>? OverrideServices { get; init; }

    public string EnvironmentName { get; init; } = "Production";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(EnvironmentName);
        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<ILogEventSink>(Sink);
            OverrideServices?.Invoke(services);
        });
    }
}
