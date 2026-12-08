// File: solusi/latihan-3/Latihan3.Tests/HttpLoggingTests.cs
using System.Collections.Concurrent;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Latihan3.Tests;

public sealed class HttpLoggingTests
{
    private sealed class Capture : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Messages { get; } = new();

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter) =>
            Messages.Enqueue(formatter(state, exception));

        public void Dispose() { }
    }

    private static async Task<string> Run(Func<HttpClient, Task> act)
    {
        var capture = new Capture();
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureLogging(logging => logging.AddProvider(capture)));

        await act(factory.CreateClient());
        return string.Join('\n', capture.Messages);
    }

    [Fact]
    public async Task DataKontakPic_TidakMasukLog()
    {
        var logs = await Run(client => client.PostAsJsonAsync(
            "/api/v1/supplier-contacts?token=query-rahasia",
            new { supplierCode = "SUP-002", picName = "Nama Rekaan", picPhone = "080000000000" }));

        Assert.Contains("/api/v1/supplier-contacts", logs);
        Assert.Contains("StatusCode: 202", logs);
        Assert.DoesNotContain("Nama Rekaan", logs);
        Assert.DoesNotContain("080000000000", logs);
        Assert.DoesNotContain("query-rahasia", logs);
    }

    [Fact]
    public async Task StockCount_BodyDicatatKarenaOptIn()
    {
        var logs = await Run(client => client.PostAsJsonAsync(
            "/api/v1/stock-counts", new { itemCode = "BB-001", quantity = 12.5m }));

        Assert.Contains("RequestBody: {\"itemCode\":\"BB-001\",\"quantity\":12.5}", logs);
    }

    [Fact]
    public async Task StockCount_FieldTambahanDariClientIkutTercatat()
    {
        var logs = await Run(client => client.PostAsJsonAsync(
            "/api/v1/stock-counts",
            new { itemCode = "BB-001", quantity = 1, picPhone = "080000000000" }));

        // Risiko yang harus disadari sebelum menyalakan body logging.
        Assert.Contains("\"picPhone\":\"080000000000\"", logs);
    }

    [Fact]
    public async Task StockCount_BodyDipotongDiBatas512Byte()
    {
        var logs = await Run(client => client.PostAsJsonAsync(
            "/api/v1/stock-counts",
            new
            {
                itemCode = "BB-001",
                quantity = 1,
                filler = new string('x', 600),
                tail = "PENANDA-UJUNG"
            }));

        Assert.Contains("RequestBody: {\"itemCode\":\"BB-001\"", logs);
        Assert.DoesNotContain("PENANDA-UJUNG", logs);
    }

    [Fact]
    public async Task Health_TidakDicatatHttpLogging()
    {
        var logs = await Run(client => client.GetAsync("/health"));

        Assert.DoesNotContain("StatusCode: 200", logs);
    }
}
