// File: tests/Belajar.PipelineApi.Tests/PipelineTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Belajar.PipelineApi.Domain;
using Belajar.PipelineApi.Observability;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Serilog.Events;
using Xunit;

namespace Belajar.PipelineApi.Tests;

public sealed class PipelineTests
{
    private static HttpRequestMessage NewPurchaseRequest(
        string? correlationId = null,
        string? user = "budi.santoso",
        string path = "/api/v1/purchase-requests")
    {
        var message = new HttpRequestMessage(HttpMethod.Post, path)
        {
            Content = JsonContent.Create(new
            {
                supplierCode = "SUP-001",
                totalAmountIdr = 12_500_000.50m,
                note = "catatan-rahasia-negosiasi"
            })
        };
        if (correlationId is not null)
        {
            message.Headers.TryAddWithoutValidation(CorrelationId.HeaderName, correlationId);
        }
        if (user is not null)
        {
            message.Headers.Add("X-Demo-User", user);
        }
        return message;
    }

    private static string Header(HttpResponseMessage response) =>
        Assert.Single(response.Headers.GetValues(CorrelationId.HeaderName));

    private static async Task<JsonElement> Json(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>();

    [Fact]
    public async Task CorrelationIdValid_DipakaiDiResponseSemuaLogDanAudit()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();

        var response = await client.SendAsync(NewPurchaseRequest("web-7f3a9c21"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal("web-7f3a9c21", Header(response));

        var events = factory.Sink.ForCorrelationId("web-7f3a9c21");
        var business = Assert.Single(events, e => e.Properties.ContainsKey("PurchaseRequestNumber"));
        Assert.Equal("budi.santoso", business.Text("Actor"));
        Assert.Equal(12_500_000.50m, ((ScalarValue)business.Properties["TotalAmountIdr"]).Value);
        Assert.NotNull(business.TraceId);
        var completion = Assert.Single(events, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal("201", completion.Text("StatusCode"));
        Assert.Equal("/api/v1/purchase-requests/", completion.Text("RoutePattern"));
        Assert.Equal("/api/v1/purchase-requests", completion.Text("RequestPath")); // bawaan Serilog

        var number = business.Text("PurchaseRequestNumber");
        var audit = await client.GetFromJsonAsync<AuditEntry[]>(
            $"/api/v1/purchase-requests/{number}/audit");
        var entry = Assert.Single(audit!);
        Assert.Equal("web-7f3a9c21", entry.CorrelationId);
        Assert.Equal("budi.santoso", entry.UserName);
        Assert.Equal(TimeSpan.Zero, entry.OccurredAtUtc.Offset);
    }

    [Theory]
    [InlineData("pendek")]
    [InlineData("ada spasi dan = tanda")]
    [InlineData("abcdefgh\"}{\"@l\":\"Fatal")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")] // 65
    public async Task CorrelationIdTidakValid_DigantiDanNilaiAslinyaTidakMasukLog(string bad)
    {
        using var factory = new ApiFactory();

        var response = await factory.CreateClient().SendAsync(NewPurchaseRequest(bad));

        var generated = Header(response);
        Assert.NotEqual(bad, generated);
        Assert.Equal(32, generated.Length);
        Assert.Contains(
            factory.Sink.ForCorrelationId(generated), e => e.Level == LogEventLevel.Warning);
        Assert.DoesNotContain(factory.Sink.Events, e => e.Everything().Contains(bad));
    }

    [Fact]
    public async Task HeaderCorrelationIdGanda_Diganti()
    {
        using var factory = new ApiFactory();
        var message = NewPurchaseRequest("pertama-0001");
        message.Headers.TryAddWithoutValidation(CorrelationId.HeaderName, "kedua-000002");

        var response = await factory.CreateClient().SendAsync(message);

        Assert.Equal(32, Header(response).Length);
    }

    [Fact]
    public async Task LogTidakMemuatBodyDanQueryString()
    {
        using var factory = new ApiFactory();

        await factory.CreateClient().SendAsync(
            NewPurchaseRequest(path: "/api/v1/purchase-requests?access_token=token-rahasia-123"));

        var completion = Assert.Single(factory.Sink.Events, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal("/api/v1/purchase-requests", completion.Text("RequestPath"));
        Assert.DoesNotContain(
            factory.Sink.Events, e => e.Everything().Contains("token-rahasia-123"));
        Assert.DoesNotContain(
            factory.Sink.Events, e => e.Everything().Contains("catatan-rahasia"));
    }

    private sealed class BrokenAuditTrail : IAuditTrail
    {
        public void Append(AuditEntry entry) =>
            throw new InvalidOperationException("Host=db-internal;Password=jangan-bocor");

        public IReadOnlyList<AuditEntry> FindByEntity(string entityId) => [];
    }

    [Fact]
    public async Task Exception_Menjadi500TersanitasiDenganHeaderDanLogBerkorelasi()
    {
        using var factory = new ApiFactory
        {
            OverrideServices = services =>
            {
                services.RemoveAll<IAuditTrail>();
                services.AddSingleton<IAuditTrail, BrokenAuditTrail>();
            }
        };
        var message = NewPurchaseRequest("insiden-000042");
        message.Headers.Add("Origin", "https://erp.jatirekaan.test");

        var response = await factory.CreateClient().SendAsync(message);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("insiden-000042", Header(response));
        Assert.True(response.Headers.Contains("Access-Control-Allow-Origin"));
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("insiden-000042", body);
        Assert.DoesNotContain("jangan-bocor", body);

        var events = factory.Sink.ForCorrelationId("insiden-000042");
        var error = Assert.Single(events, e => e.Exception is not null);
        Assert.Contains("FallbackExceptionHandler", error.Text("SourceContext"));
        var completion = Assert.Single(events, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal(LogEventLevel.Error, completion.Level);
        Assert.Equal("500", completion.Text("StatusCode"));
        Assert.Equal("/api/v1/purchase-requests/", completion.Text("RoutePattern"));
        // .NET 10: middleware bawaan tidak mencatat ulang exception yang sudah ditangani.
        Assert.DoesNotContain(factory.Sink.Events, e =>
            e.Text("SourceContext")?.Contains("ExceptionHandlerMiddleware") == true);
    }

    [Fact]
    public async Task Exception_DenganAcceptBukanJson_TetapTercatatSatuKali()
    {
        using var factory = new ApiFactory
        {
            OverrideServices = services =>
            {
                services.RemoveAll<IAuditTrail>();
                services.AddSingleton<IAuditTrail, BrokenAuditTrail>();
            }
        };
        var message = NewPurchaseRequest("insiden-000043");
        message.Headers.Add("Accept", "text/html");

        var response = await factory.CreateClient().SendAsync(message);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("insiden-000043", Header(response));
        Assert.Empty(await response.Content.ReadAsStringAsync());
        var error = Assert.Single(factory.Sink.Events, e => e.Exception is not null);
        Assert.Contains("FallbackExceptionHandler", error.Text("SourceContext"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Budi; DROP")]
    public async Task EndpointFilter_MenolakActorTidakValidTanpaMenjalankanHandler(string? user)
    {
        using var factory = new ApiFactory();

        var response = await factory.CreateClient().SendAsync(
            NewPurchaseRequest("filter-000001", user));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(
            "filter-000001", (await Json(response)).GetProperty("correlationId").GetString());
        Assert.DoesNotContain(
            factory.Sink.Events, e => e.Properties.ContainsKey("PurchaseRequestNumber"));
    }

    [Fact]
    public async Task ActionFilter_MemeriksaActorPadaController()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        const string url = "/api/v1/work-orders/WO-0007/release";

        var rejected = await client.PostAsJsonAsync(url, new { plannedQuantity = 20 });

        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        var problem = await Json(rejected);
        Assert.Equal(Header(rejected), problem.GetProperty("correlationId").GetString());
        Assert.Contains("X-Demo-User", problem.GetProperty("title").GetString());

        client.DefaultRequestHeaders.Add("X-Demo-User", "yusuf.hidayat");
        var accepted = await client.PostAsJsonAsync(url, new { plannedQuantity = 20 });

        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
        Assert.Equal("yusuf.hidayat", (await Json(accepted)).GetProperty("releasedBy").GetString());
        var audit = factory.Services.GetRequiredService<IAuditTrail>().FindByEntity("WO-0007");
        Assert.Equal(Header(accepted), Assert.Single(audit).CorrelationId);
        var business = Assert.Single(
            factory.Sink.ForCorrelationId(Header(accepted)),
            e => e.Properties.ContainsKey("WorkOrderNumber"));
        Assert.Equal("yusuf.hidayat", business.Text("Actor"));
    }

    [Theory]
    [InlineData("Development")] // Minimal API melempar BadHttpRequestException
    [InlineData("Production")]  // Minimal API langsung menjawab 400
    public async Task BodyJsonRusak_Dijawab400BukanErrorServer(string environment)
    {
        using var factory = new ApiFactory { EnvironmentName = environment };
        var message = NewPurchaseRequest("rusak-000001");
        message.Content = new StringContent("{bad json", Encoding.UTF8, "application/json");

        var response = await factory.CreateClient().SendAsync(message);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(
            "rusak-000001", (await Json(response)).GetProperty("correlationId").GetString());
        Assert.DoesNotContain(factory.Sink.Events, e => e.Level >= LogEventLevel.Error);
        var completion = Assert.Single(factory.Sink.Events, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal("400", completion.Text("StatusCode"));
    }

    [Fact]
    public async Task Health_TidakMasukLogPadaLevelDefault()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();

        await client.GetAsync("/health");
        await client.GetAsync("/tidak-ada");

        var completion = Assert.Single(factory.Sink.Events, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal("/tidak-ada", completion.Text("RequestPath"));
    }

    [Fact]
    public async Task RequestBersamaan_CorrelationIdTidakTertukar()
    {
        const int count = 25;
        using var factory = new ApiFactory
        {
            OverrideServices = services =>
                services.AddSingleton<IStartupFilter>(new HoldBodyFilter(count))
        };
        var client = factory.CreateClient();

        var responses = await Task.WhenAll(Enumerable.Range(1, count)
            .Select(i => client.SendAsync(NewPurchaseRequest($"paralel-{i:D4}"))));

        var audit = factory.Services.GetRequiredService<IAuditTrail>();
        for (var i = 1; i <= count; i++)
        {
            var id = $"paralel-{i:D4}";
            Assert.Equal(id, Header(responses[i - 1]));
            var number = (await Json(responses[i - 1])).GetProperty("number").GetString()!;
            Assert.Equal(id, Assert.Single(audit.FindByEntity(number)).CorrelationId);
            var business = Assert.Single(
                factory.Sink.ForCorrelationId(id),
                e => e.Properties.ContainsKey("PurchaseRequestNumber"));
            Assert.Equal(number, business.Text("PurchaseRequestNumber"));
        }
    }

    [Fact]
    public async Task ApiController_MemvalidasiModelSebelumActionFilterBerjalan()
    {
        using var factory = new ApiFactory();

        // Tanpa X-Demo-User DAN body tidak valid: yang menjawab adalah validasi model.
        var response = await factory.CreateClient().PostAsJsonAsync(
            "/api/v1/work-orders/WO-0007/release", new { plannedQuantity = 0 });

        var problem = await Json(response);
        Assert.True(problem.GetProperty("errors").TryGetProperty("PlannedQuantity", out _));
    }

    [Fact]
    public async Task RouteTidakAda_MendapatProblemDetailsDenganCorrelationId()
    {
        using var factory = new ApiFactory();

        var response = await factory.CreateClient().GetAsync("/tidak-ada");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(
            Header(response), (await Json(response)).GetProperty("correlationId").GetString());
    }
}
