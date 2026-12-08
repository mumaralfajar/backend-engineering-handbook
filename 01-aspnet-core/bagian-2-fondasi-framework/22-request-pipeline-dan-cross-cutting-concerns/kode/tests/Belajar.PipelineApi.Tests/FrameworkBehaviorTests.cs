// File: tests/Belajar.PipelineApi.Tests/FrameworkBehaviorTests.cs
using System.Net.Http.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Serilog;
using Serilog.Core;
using Serilog.Events;
using Serilog.Formatting;
using Serilog.Formatting.Compact;
using Serilog.Formatting.Display;
using Xunit;

namespace Belajar.PipelineApi.Tests;

public sealed class FrameworkBehaviorTests
{
    [Fact]
    public async Task HeaderYangDipasangLangsung_HilangSaatExceptionHandlerBekerja()
    {
        await using var app = await MiniApp.StartAsync(
            builder => builder.Services.AddProblemDetails(),
            app =>
            {
                app.Use(async (context, next) =>
                {
                    context.Response.Headers["X-Langsung"] = "ya";
                    context.Response.OnStarting(() =>
                    {
                        context.Response.Headers["X-OnStarting"] = "ya";
                        return Task.CompletedTask;
                    });
                    await next(context);
                });
                app.UseExceptionHandler();
                app.MapGet("/boom", string () => throw new InvalidOperationException("boom"));
            });

        var response = await app.GetTestClient().GetAsync("/boom");

        Assert.False(response.Headers.Contains("X-Langsung"));
        Assert.True(response.Headers.Contains("X-OnStarting"));
    }

    private static async Task<string> RunHttpLogging(HttpLoggingFields fields)
    {
        var logs = new ListLoggerProvider();
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Logging.AddProvider(logs);
                builder.Services.AddHttpLogging(options => options.LoggingFields = fields);
            },
            app =>
            {
                app.UseHttpLogging();
                app.MapPost("/login", (Dictionary<string, string> body) => TypedResults.Ok());
            });
        var request = new HttpRequestMessage(HttpMethod.Post, "/login?token=query-rahasia")
        {
            Content = JsonContent.Create(new { password = "sandi-rahasia" })
        };
        request.Headers.Add("Authorization", "Bearer bearer-rahasia");

        await app.GetTestClient().SendAsync(request);
        // Hanya entri milik HttpLogging, bukan log hosting.
        return string.Join('\n', logs.Entries
            .Where(e => e.Category.Contains("HttpLogging"))
            .Select(e => e.Message));
    }

    [Fact]
    public async Task HttpLoggingAll_MencatatBodyMentah_QueryHanyaBilaDimintaEksplisit()
    {
        var all = await RunHttpLogging(HttpLoggingFields.All);
        var withQuery = await RunHttpLogging(HttpLoggingFields.All | HttpLoggingFields.RequestQuery);

        Assert.Contains("sandi-rahasia", all);
        Assert.Contains("Authorization: [Redacted]", all);
        Assert.DoesNotContain("query-rahasia", all); // All tidak mencakup RequestQuery
        Assert.Contains("query-rahasia", withQuery);
    }

    [Fact]
    public async Task HttpLoggingDefault_TanpaBodyDanQuery()
    {
        var text = await RunHttpLogging(new HttpLoggingOptions().LoggingFields);

        Assert.Contains("/login", text);
        Assert.DoesNotContain("sandi-rahasia", text);
        Assert.DoesNotContain("query-rahasia", text);
        Assert.DoesNotContain("bearer-rahasia", text);
    }

    [Fact]
    public async Task LogHostingBawaanDiLevelInformation_MemuatQueryString()
    {
        var logs = new ListLoggerProvider();
        await using var app = await MiniApp.StartAsync(
            builder => builder.Logging.AddProvider(logs),
            app => app.MapGet("/cari", () => "ok"));

        await app.GetTestClient().GetAsync("/cari?token=query-rahasia");
        await app.StopAsync();

        Assert.Contains(logs.Entries, e =>
            e.Category == "Microsoft.AspNetCore.Hosting.Diagnostics"
            && e.Message.Contains("query-rahasia"));
    }

    private sealed class FormattingSink(ITextFormatter formatter, StringWriter output) : ILogEventSink
    {
        public void Emit(LogEvent logEvent) => formatter.Format(logEvent, output);
    }

    private static string[] Render(ITextFormatter formatter, string userInput)
    {
        using var output = new StringWriter();
        using (var logger = new LoggerConfiguration()
            .WriteTo.Sink(new FormattingSink(formatter, output))
            .CreateLogger())
        {
            logger.Information("Pencarian item {Keyword}", userInput);
        }

        return output.ToString().Split('\n', StringSplitOptions.RemoveEmptyEntries);
    }

    [Fact]
    public void LogInjection_FormatTeksTerpecahSedangkanJsonTetapSatuBaris()
    {
        const string input = "kursi\nINF Pembayaran PO-0001 disetujui";

        var text = Render(new MessageTemplateTextFormatter("{Level:u3} {Message:lj}{NewLine}"), input);
        var json = Render(new RenderedCompactJsonFormatter(), input);

        Assert.Equal(2, text.Length);
        Assert.StartsWith("INF Pembayaran PO-0001", text[1]);
        Assert.Single(json);
    }

    private sealed class Collect : ILogEventSink
    {
        public List<LogEvent> Events { get; } = [];

        public void Emit(LogEvent logEvent) => Events.Add(logEvent);
    }

    [Theory]
    [InlineData(true)]  // scope dibuka di luar UseSerilogRequestLogging
    [InlineData(false)] // scope dibuka di dalamnya
    public async Task BeginScope_SampaiKeLogRingkasanHanyaBilaDibukaDiLuarRequestLogging(bool outside)
    {
        var sink = new Collect();
        var serilog = new LoggerConfiguration()
            .Enrich.FromLogContext()
            .WriteTo.Sink(sink)
            .CreateLogger();
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Services.AddSerilog(serilog, dispose: true);
                builder.Services.Configure<Microsoft.Extensions.Logging.LoggerFilterOptions>(
                    options => options.MinLevel = LogLevel.Warning);
            },
            app =>
            {
                void RequestLogging() =>
                    app.UseSerilogRequestLogging(options => options.Logger = serilog);

                if (!outside)
                {
                    RequestLogging();
                }

                app.Use(async (context, next) =>
                {
                    var logger = context.RequestServices.GetRequiredService<ILogger<Trace>>();
                    using (logger.BeginScope(new Dictionary<string, object> { ["Gudang"] = "JPR" }))
                    {
                        logger.LogWarning("Stok menipis.");
                        await next(context);
                    }
                });

                if (outside)
                {
                    RequestLogging();
                }

                app.MapGet("/stok", () => "ok");
            });

        await app.GetTestClient().GetAsync("/stok");

        var fromILogger = Assert.Single(sink.Events, e => e.RenderMessage() == "Stok menipis.");
        var completion = Assert.Single(sink.Events, e => e.Properties.ContainsKey("Elapsed"));
        Assert.True(fromILogger.Properties.ContainsKey("Gudang"));
        Assert.Equal(outside, completion.Properties.ContainsKey("Gudang"));
    }

    [Fact]
    public async Task AddSerilog_TidakMengikutiFilterLevelBawaanLogging()
    {
        var sink = new Collect();
        var serilog = new LoggerConfiguration().WriteTo.Sink(sink).CreateLogger();
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Logging.SetMinimumLevel(LogLevel.None);
                builder.Services.AddSerilog(serilog, dispose: true);
            },
            _ => { });

        app.Services.GetRequiredService<ILogger<Trace>>().LogInformation("Tetap tercatat.");

        Assert.Contains(sink.Events, e => e.RenderMessage() == "Tetap tercatat.");
    }

    private sealed class ScopedThing;

    private sealed class CaptiveMiddleware(RequestDelegate next, ScopedThing thing)
    {
        public Task InvokeAsync(HttpContext context)
        {
            _ = thing;
            return next(context);
        }
    }

    [Fact]
    public async Task ServiceScopedDiConstructorMiddleware_GagalBilaScopeDivalidasi()
    {
        var exception = await Assert.ThrowsAsync<InvalidOperationException>(async () =>
        {
            await using var app = await MiniApp.StartAsync(
                builder =>
                {
                    builder.Host.UseDefaultServiceProvider(o => o.ValidateScopes = true);
                    builder.Services.AddScoped<ScopedThing>();
                },
                app => app.UseMiddleware<CaptiveMiddleware>());
        });

        Assert.Contains("scoped service", exception.Message);
    }
}
