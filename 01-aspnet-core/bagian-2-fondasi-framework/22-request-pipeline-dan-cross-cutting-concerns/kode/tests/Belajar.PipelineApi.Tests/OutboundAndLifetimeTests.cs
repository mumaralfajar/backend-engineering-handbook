// File: tests/Belajar.PipelineApi.Tests/OutboundAndLifetimeTests.cs
using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace Belajar.PipelineApi.Tests;

// Contoh DelegatingHandler: menambahkan satu header ke setiap panggilan keluar.
public sealed class ClientAppHeaderHandler : DelegatingHandler
{
    protected override Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken cancellationToken)
    {
        request.Headers.Add("X-Client-App", "jati-erp");
        return base.SendAsync(request, cancellationToken); // seperti next pada middleware
    }
}

public sealed class OutboundAndLifetimeTests
{
    private sealed class Marker
    {
        public string Value { get; set; } = "";
    }

    // Pengganti server tujuan, tanpa jaringan.
    private sealed class StubServer : HttpMessageHandler
    {
        public string? ReceivedClientApp { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            ReceivedClientApp = request.Headers.TryGetValues("X-Client-App", out var values)
                ? string.Join(',', values)
                : null;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        }
    }

    private sealed class MarkerReadingHandler(Marker marker, List<string> seen) : DelegatingHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            seen.Add(marker.Value);
            return base.SendAsync(request, cancellationToken);
        }
    }

    [Fact]
    public async Task DelegatingHandler_MenambahHeaderPadaPanggilanKeluar()
    {
        var server = new StubServer();
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Services.AddTransient<ClientAppHeaderHandler>();
                builder.Services
                    .AddHttpClient("gudang", client => client.BaseAddress = new Uri("https://gudang.test/"))
                    .AddHttpMessageHandler<ClientAppHeaderHandler>()
                    .ConfigurePrimaryHttpMessageHandler(() => server);
            },
            _ => { });

        var client = app.Services.GetRequiredService<IHttpClientFactory>().CreateClient("gudang");
        await client.GetAsync("stok");

        Assert.Equal("jati-erp", server.ReceivedClientApp);
    }

    [Fact]
    public async Task HandlerDariFactory_TidakMelihatServiceScopedMilikRequest()
    {
        var seen = new List<string>();
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Services.AddScoped<Marker>();
                builder.Services.AddTransient(services =>
                    new MarkerReadingHandler(services.GetRequiredService<Marker>(), seen));
                builder.Services
                    .AddHttpClient("gudang", client => client.BaseAddress = new Uri("https://gudang.test/"))
                    .AddHttpMessageHandler<MarkerReadingHandler>()
                    .ConfigurePrimaryHttpMessageHandler(() => new StubServer());
            },
            app => app.MapGet("/panggil", async (Marker marker, IHttpClientFactory clients) =>
            {
                marker.Value = "milik-request";
                await clients.CreateClient("gudang").GetAsync("stok");
            }));

        await app.GetTestClient().GetAsync("/panggil");

        Assert.Equal("", Assert.Single(seen));
    }

    private sealed class CaptiveWriter(RequestDelegate next, Marker marker)
    {
        public Task InvokeAsync(HttpContext context)
        {
            marker.Value = "ditulis-middleware";
            return next(context);
        }
    }

    [Fact]
    public async Task TanpaValidasiScope_ServiceDiRequestAdalahInstanceLainYangKosong()
    {
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Host.UseDefaultServiceProvider(o => o.ValidateScopes = false);
                builder.Services.AddScoped<Marker>();
            },
            app =>
            {
                app.UseMiddleware<CaptiveWriter>();
                app.MapGet("/baca", (Marker marker) => $"[{marker.Value}]");
            });

        var body = await app.GetTestClient().GetStringAsync("/baca");

        Assert.Equal("[]", body);
    }
}
