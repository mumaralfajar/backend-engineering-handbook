// File: solusi/latihan-4/Latihan4.Tests/PropagationTests.cs
using System.Collections.Concurrent;
using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Latihan4.Tests;

public sealed class PropagationTests
{
    // Pengganti server ekspedisi: mencatat header yang diterima, tanpa jaringan.
    private sealed class FakeCarrier : HttpMessageHandler
    {
        public ConcurrentDictionary<string, string> ReceivedByPath { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            ReceivedByPath[request.RequestUri!.AbsolutePath] =
                request.Headers.TryGetValues("X-Correlation-Id", out var values)
                    ? string.Join(',', values)
                    : "";
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        }
    }

    private static WebApplicationFactory<Program> Factory(FakeCarrier carrier) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services
                .AddHttpClient("ekspedisi")
                .ConfigurePrimaryHttpMessageHandler(() => carrier)));

    [Fact]
    public async Task IdDiteruskanDanTidakTertukarAntarRequest()
    {
        var carrier = new FakeCarrier();
        using var factory = Factory(carrier);
        var client = factory.CreateClient();

        var sends = Enumerable.Range(1, 20).Select(i =>
        {
            var message = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/deliveries/DO-{i:D4}/book");
            message.Headers.Add("X-Correlation-Id", $"paralel-{i:D4}");
            return client.SendAsync(message);
        });
        await Task.WhenAll(sends);

        for (var i = 1; i <= 20; i++)
        {
            Assert.Equal($"paralel-{i:D4}", carrier.ReceivedByPath[$"/bookings/DO-{i:D4}"]);
        }
    }

    [Fact]
    public async Task TanpaHeaderDariClient_IdBuatanServerYangDiteruskan()
    {
        var carrier = new FakeCarrier();
        using var factory = Factory(carrier);

        var response = await factory.CreateClient().PostAsync("/api/v1/deliveries/DO-0001/book", null);

        var id = Assert.Single(response.Headers.GetValues("X-Correlation-Id"));
        Assert.Equal(id, carrier.ReceivedByPath["/bookings/DO-0001"]);
    }

    [Fact]
    public async Task DiLuarRequest_TidakAdaHeaderYangDikarang()
    {
        var carrier = new FakeCarrier();
        using var factory = Factory(carrier);
        var client = factory.Services.GetRequiredService<IHttpClientFactory>().CreateClient("ekspedisi");

        await client.GetAsync("status");

        Assert.Equal("", carrier.ReceivedByPath["/status"]);
    }
}
