using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.EfAdvApi.Tests;

public sealed class EfAdvIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private readonly WebApplicationFactory<Program> _factory;

    public EfAdvIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task SoftDeleteGlobalFilterMultiCompanyDanTemporalPriceBerfungsi()
    {
        var t1 = DateTimeOffset.Parse("2026-12-01T00:00:00Z");
        var t2 = DateTimeOffset.Parse("2026-12-10T00:00:00Z");

        await _client.PostAsJsonAsync("/api/ef-adv/items", new { sku = "JATI-01", companyId = "JATI", priceIdr = 100_000m, effectiveFromUtc = t1 });
        await _client.PostAsJsonAsync("/api/ef-adv/items", new { sku = "JATI-01", companyId = "JATI", priceIdr = 125_000m, effectiveFromUtc = t2 });
        await _client.PostAsJsonAsync("/api/ef-adv/items", new { sku = "ROTAN-01", companyId = "ROTAN", priceIdr = 50_000m, effectiveFromUtc = t1 });

        var hist = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items/JATI-01/price-as-of?asOfUtc=2026-12-05T00:00:00Z");
        Assert.Equal(100_000m, hist.GetProperty("priceIdr").GetDecimal());

        var del = await _client.DeleteAsync("/api/ef-adv/items/JATI-01?companyId=JATI");
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);

        // Global query filter menyembunyikan data terhapus dan mengisolasi companyId
        var listJati = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items?companyId=JATI");
        Assert.Equal(0, listJati.GetArrayLength());

        var listRotan = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items?companyId=ROTAN");
        Assert.Equal(1, listRotan.GetArrayLength());

        // Bypass filter tanpa izin eksplisit ditolak
        var bypass = await _client.GetAsync("/api/ef-adv/items?companyId=JATI&includeDeleted=true");
        Assert.Equal(HttpStatusCode.Forbidden, bypass.StatusCode);

        // Bypass dengan izin audit mengembalikan baris soft-deleted melalui IgnoreQueryFilters()
        var auditList = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items?companyId=JATI&includeDeleted=true&auditAuthorized=true");
        Assert.Equal(1, auditList.GetArrayLength());
        Assert.True(auditList[0].GetProperty("isDeleted").GetBoolean());
        Assert.Equal("JATI-01", auditList[0].GetProperty("sku").GetString());

        var svc = _factory.Services.GetRequiredService<EfAdvancedCatalogService>();
        Assert.Contains(svc.AuditTrail, a => a.StartsWith("INSERT:JATI:JATI-01"));
        Assert.Contains(svc.AuditTrail, a => a.StartsWith("UPDATE:JATI:JATI-01"));
        Assert.Contains(svc.AuditTrail, a => a.StartsWith("SOFT_DELETE:JATI:JATI-01"));
    }
}
