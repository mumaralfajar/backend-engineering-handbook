using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan2.Tests;

public sealed class FluentValidationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public FluentValidationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task FluentValidation_MemeriksaAturanKondisionalUrgent()
    {
        var invalid = await _client.PostAsJsonAsync("/shipments", new
        {
            waybillCode = "JRF-SHP-001",
            priority = "URGENT",
            urgentReason = "Pendek",
            freightCostIdr = 250000m,
            dispatchedAtUtc = "2026-06-01T08:00:00Z",
            estimatedArrivalUtc = "2026-06-01T07:00:00Z"
        });

        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using var json = JsonDocument.Parse(await invalid.Content.ReadAsStringAsync());
        var errors = json.RootElement.GetProperty("errors");
        Assert.True(errors.TryGetProperty("UrgentReason", out _));
        Assert.True(errors.TryGetProperty("EstimatedArrivalUtc", out _));

        var valid = await _client.PostAsJsonAsync("/shipments", new
        {
            waybillCode = "JRF-SHP-001",
            priority = "URGENT",
            urgentReason = "Permintaan pengiriman pameran kayu jati di Jakarta.",
            freightCostIdr = 250000m,
            dispatchedAtUtc = "2026-06-01T08:00:00Z",
            estimatedArrivalUtc = "2026-06-03T10:00:00Z"
        });
        Assert.Equal(HttpStatusCode.Created, valid.StatusCode);
    }
}
