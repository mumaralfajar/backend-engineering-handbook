using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.LegacyApi.Tests;

public sealed class LegacyIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public LegacyIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task YarpStranglerRoutesGetBinStockToNewAndConfirmTransferToLegacy()
    {
        var r1 = await _client.GetFromJsonAsync<JsonElement>("/api/legacy/route/GetBinStock");
        var r2 = await _client.GetFromJsonAsync<JsonElement>("/api/legacy/route/ConfirmTransfer");

        Assert.Equal("inventory-net10", r1.GetProperty("cluster").GetString());
        Assert.Equal("wcf-surabaya-legacy", r2.GetProperty("cluster").GetString());
    }

    [Fact]
    public async Task WcfReconcileReportsDiscrepanciesWithoutSilentOverwrite()
    {
        var res = await _client.PostAsJsonAsync("/api/legacy/wcf/reconcile", new
        {
            erpStock = new Dictionary<string, int> { ["KAYU-JATI"] = 50, ["MDF-12"] = 20 },
            wcfSurabayaStock = new Dictionary<string, int> { ["KAYU-JATI"] = 47, ["MDF-12"] = 20 },
        });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var json = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(json.GetProperty("matched").GetBoolean());
        Assert.False(json.GetProperty("overwritten").GetBoolean());
        Assert.Equal(1, json.GetProperty("discrepancies").GetArrayLength());
    }
}
