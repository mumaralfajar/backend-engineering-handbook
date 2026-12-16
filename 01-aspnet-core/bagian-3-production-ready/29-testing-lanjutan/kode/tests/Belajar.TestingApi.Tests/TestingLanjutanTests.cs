using System.Net.Http.Json;
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.TestingApi.Tests;

public sealed class TestingLanjutanTests : IClassFixture<WebApplicationFactory<Program>>
{
    private sealed class FixedTime(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private readonly WebApplicationFactory<Program> _factory;

    public TestingLanjutanTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task BR24_PpnDppNilaiLainDanBR13_MovingAverageSesuaiContoh()
    {
        HttpClient client = _factory.CreateClient();

        HttpResponseMessage taxRes = await client.PostAsJsonAsync("/api/v1/tax/calculate",
            new { qty = 10m, unitPrice = 1_500_000m, discountRate = 0.05m });
        taxRes.EnsureSuccessStatusCode();
        TaxLineResult tax = (await taxRes.Content.ReadFromJsonAsync<TaxLineResult>())!;
        Assert.Equal(14_250_000m, tax.LineNet);
        Assert.Equal(13_062_500m, tax.DppNilaiLain);
        Assert.Equal(1_567_500m, tax.Ppn);

        HttpResponseMessage mvRes = await client.PostAsJsonAsync("/api/v1/inventory/moving-average",
            new { initQty = 10m, initValue = 80_000_000m, inQty = 5m, inCost = 8_600_000m, outQty = 4m });
        mvRes.EnsureSuccessStatusCode();
        StockValuation mv = (await mvRes.Content.ReadFromJsonAsync<StockValuation>())!;
        Assert.Equal(11m, mv.OnHandQty);
        Assert.Equal(90_200_000m, mv.TotalValue);
        Assert.Equal(8_200_000m, mv.MovingAverageCost);
    }

    [Fact]
    public void TimeProviderKontrakEkspedisiDanArchitectureBoundary()
    {
        var t0 = new DateTimeOffset(2026, 6, 1, 0, 0, 0, TimeSpan.Zero);
        var svc14 = new ErpPricingService(new FixedTime(t0.AddDays(14)));
        var svc15 = new ErpPricingService(new FixedTime(t0.AddDays(15)));
        Assert.False(svc14.IsReservationExpired(t0));
        Assert.True(svc15.IsReservationExpired(t0));

        Assert.True(CourierContractVerifier.IsValidPayload(new Dictionary<string, object?>
        {
            ["trackingNo"] = "EXP-001",
            ["deliveryOrderNo"] = "DO/JRF/2026/06/00001",
            ["status"] = "DELIVERED",
            ["deliveredAtUtc"] = "2026-06-15T10:00:00Z"
        }));

        foreach (FieldInfo f in typeof(ErpPricingService).GetFields(BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance))
        {
            Assert.DoesNotContain("DbContext", f.FieldType.Name);
        }
    }
}
