// File: tests/Belajar.ValidationApi.Tests/ValidationAndOpenApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.ValidationApi.Tests;

public sealed class ValidationAndOpenApiTests : IClassFixture<ValidationAndOpenApiTests.ApiFactory>
{
    public sealed class FixedTimeProvider : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() =>
            new(2026, 4, 15, 3, 30, 0, TimeSpan.Zero);
    }

    public sealed class ApiFactory : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<TimeProvider>();
                services.AddSingleton<TimeProvider, FixedTimeProvider>();
            });
        }
    }

    private readonly HttpClient _client;

    public ValidationAndOpenApiTests(ApiFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AddValidation_MenolakInputDataAnnotationsDanIValidatableObjectSebagaiProblemDetails()
    {
        var invalidPayload = new
        {
            sku = "BAD-SKU",
            name = "A",
            unitCostIdr = 500m,
            isHazardous = true,
            maxStorageDays = 180
        };

        var response = await _client.PostAsJsonAsync("/api/v1/materials", invalidPayload);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);

        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        Assert.Equal(400, root.GetProperty("status").GetInt32());
        Assert.True(root.TryGetProperty("traceId", out _));
        Assert.True(root.TryGetProperty("errors", out var errors));
        Assert.True(errors.EnumerateObject().Any());
    }

    [Fact]
    public async Task CreateMaterialValid_Mengembalikan201DanKonflik409SaatDuplikat()
    {
        var payload = new
        {
            sku = "JRF-ROT1",
            name = "Rotan Anyam Cirebon",
            unitCostIdr = 250000m,
            isHazardous = false,
            maxStorageDays = 120
        };

        var first = await _client.PostAsJsonAsync("/api/v1/materials", payload);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal("/api/v1/materials/JRF-ROT1", first.Headers.Location?.ToString());

        var duplicate = await _client.PostAsJsonAsync("/api/v1/materials", payload);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal("application/problem+json", duplicate.Content.Headers.ContentType?.MediaType);

        using var json = JsonDocument.Parse(await duplicate.Content.ReadAsStringAsync());
        Assert.Equal("RESOURCE_CONFLICT", json.RootElement.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task FluentValidation_MenolakJadwalTerbalikDanMembuatWorkOrderValid()
    {
        var invalidSchedule = new
        {
            orderNumber = "WO-2026-101",
            materialSku = "JRF-KAYU",
            quantity = 10,
            budgetLimitIdr = 50_000_000m,
            startDateUtc = "2026-05-10T02:00:00Z",
            dueDateUtc = "2026-05-05T02:00:00Z",
            rushOrder = false
        };

        var badResponse = await _client.PostAsJsonAsync("/api/v1/work-orders", invalidSchedule);
        Assert.Equal(HttpStatusCode.BadRequest, badResponse.StatusCode);
        Assert.Equal("application/problem+json", badResponse.Content.Headers.ContentType?.MediaType);

        using var badJson = JsonDocument.Parse(await badResponse.Content.ReadAsStringAsync());
        Assert.True(badJson.RootElement.GetProperty("errors").TryGetProperty("DueDateUtc", out _));

        var validOrder = new
        {
            orderNumber = "WO-2026-102",
            materialSku = "JRF-KAYU",
            quantity = 4,
            budgetLimitIdr = 10_000_000m,
            startDateUtc = "2026-05-01T02:00:00Z",
            dueDateUtc = "2026-05-08T02:00:00Z",
            rushOrder = false
        };

        var created = await _client.PostAsJsonAsync("/api/v1/work-orders", validOrder);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        using var createdJson = JsonDocument.Parse(await created.Content.ReadAsStringAsync());
        Assert.Equal(5_000_000m, createdJson.RootElement.GetProperty("estimatedTotalIdr").GetDecimal());
        Assert.Equal("2026-04-15T03:30:00+00:00", createdJson.RootElement.GetProperty("createdAtUtc").GetString());
    }

    [Fact]
    public async Task ExceptionHandlers_Memetakan404_422_Dan500TersanitasiTanpaBocoranRahasia()
    {
        var missing = await _client.GetAsync("/api/v1/work-orders/WO-9999-999");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("application/problem+json", missing.Content.Headers.ContentType?.MediaType);

        var budgetExceeded = new
        {
            orderNumber = "WO-2026-205",
            materialSku = "JRF-KAYU",
            quantity = 10,
            budgetLimitIdr = 1_000_000m,
            startDateUtc = "2026-05-01T02:00:00Z",
            dueDateUtc = "2026-05-08T02:00:00Z",
            rushOrder = false
        };

        var ruleError = await _client.PostAsJsonAsync("/api/v1/work-orders", budgetExceeded);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, ruleError.StatusCode);
        using var ruleJson = JsonDocument.Parse(await ruleError.Content.ReadAsStringAsync());
        Assert.Equal("BUDGET_LIMIT_EXCEEDED", ruleJson.RootElement.GetProperty("errorCode").GetString());

        var crash = await _client.PostAsync("/api/v1/diagnostics/simulate-crash", content: null);
        Assert.Equal(HttpStatusCode.InternalServerError, crash.StatusCode);
        Assert.Equal("application/problem+json", crash.Content.Headers.ContentType?.MediaType);

        var crashBody = await crash.Content.ReadAsStringAsync();
        Assert.DoesNotContain("ERP-DB-CLUSTER-01", crashBody);
        using var crashJson = JsonDocument.Parse(crashBody);
        Assert.True(crashJson.RootElement.TryGetProperty("traceId", out _));
    }

    [Fact]
    public async Task OpenApiDanScalarUi_TersediaDenganMetadataLengkap()
    {
        var openApi = await _client.GetAsync("/openapi/v1.json");
        Assert.Equal(HttpStatusCode.OK, openApi.StatusCode);

        var doc = await openApi.Content.ReadAsStringAsync();
        Assert.Contains("PT Jati Rekaan Furnitama", doc);
        Assert.Contains("/api/v1/materials", doc);
        Assert.Contains("/api/v1/work-orders", doc);

        var scalar = await _client.GetAsync("/scalar/v1");
        Assert.Equal(HttpStatusCode.OK, scalar.StatusCode);
        var html = await scalar.Content.ReadAsStringAsync();
        Assert.Contains("scalar", html, StringComparison.OrdinalIgnoreCase);
    }
}
