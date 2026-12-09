// File: tests/Belajar.DataAccessApi.Tests/RelationApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class RelationApiTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private static string[] Strings(JsonElement array, string property) =>
        [.. array.EnumerateArray().Select(e => e.GetProperty(property).GetString()!)];

    [Fact]
    public async Task DetailSupplier_TigaKoleksiDalamEmpatCommand()
    {
        var sql = new SqlRecorder();
        using var factory = ApiFactory.Create(fixture, interceptors: sql);
        using var client = factory.CreateClient();

        var supplier = await client.GetFromJsonAsync<JsonElement>("/api/v1/suppliers/sup-jati-01");

        Assert.Equal(["Budi Contoh", "Sari Contoh"], Strings(supplier.GetProperty("contacts"), "name"));
        Assert.Equal(["RM-JATI-PAPAN", "SF-RANGKA-KM01"], Strings(supplier.GetProperty("approvedItems"), "code"));
        Assert.Equal(
            ["PO/JRF/2026/12/00001", "PO/JRF/2026/11/00001"],
            Strings(supplier.GetProperty("recentOrders"), "number"));
        Assert.Equal(4, sql.Commands.Count);
    }

    [Fact]
    public async Task SetujuiDanCabutItemSupplier()
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();
        const string url = "/api/v1/suppliers/SUP-FIN-02/items/FG-KM01-JATI";

        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsync(url, null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsync(url, null)).StatusCode);
        Assert.Equal(1, await CountLinksAsync("SUP-FIN-02", "FG-KM01-JATI"));
        Assert.Equal(1, await CountLinksAsync("SUP-FIN-02", "RM-SEKRUP-4"));

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync(url)).StatusCode);
        Assert.Equal(0, await CountLinksAsync("SUP-FIN-02", "FG-KM01-JATI"));
        Assert.Equal(1, await CountLinksAsync("SUP-FIN-02", "RM-SEKRUP-4"));
    }

    [Fact]
    public async Task SetujuiBersamaan_KeduanyaBerhasilSatuBaris()
    {
        var barrier = new SaveBarrier(2);
        using var factory = ApiFactory.Create(fixture, interceptors: barrier);
        using var client = factory.CreateClient();
        const string url = "/api/v1/suppliers/SUP-FIN-02/items/SF-RANGKA-KM01";

        var responses = await Task.WhenAll(client.PutAsync(url, null), client.PutAsync(url, null));

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
        Assert.Equal(1, await CountLinksAsync("SUP-FIN-02", "SF-RANGKA-KM01"));
    }

    [Theory]
    [InlineData("GET", "/api/v1/suppliers/TIDAK-ADA")]
    [InlineData("PUT", "/api/v1/suppliers/TIDAK-ADA/items/RM-SEKRUP-4")]
    [InlineData("PUT", "/api/v1/suppliers/SUP-FIN-02/items/TIDAK-ADA")]
    [InlineData("DELETE", "/api/v1/suppliers/SUP-FIN-02/items/RM-JATI-PAPAN")]
    [InlineData("GET", "/api/v1/items/TIDAK-ADA/bom")]
    [InlineData("GET", "/api/v1/items/RM-SEKRUP-4/bom")]
    [InlineData("GET", "/api/v1/warehouses/TIDAK-ADA/items/RM-SEKRUP-4/stock-card")]
    [InlineData("GET", "/api/v1/warehouses/JPR-BB/items/TIDAK-ADA/stock-card")]
    [InlineData("GET", "/api/v1/reports/inventory-value?warehouseCode=TIDAK-ADA")]
    public async Task DataTidakAda404(string method, string url)
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), url));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Bom_MengembalikanKomponenSatuTingkat()
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var bom = await client.GetFromJsonAsync<JsonElement>("/api/v1/items/fg-km01-jati/bom");

        Assert.Equal(["RM-SEKRUP-4", "SF-RANGKA-KM01"], Strings(bom.GetProperty("components"), "componentCode"));
    }

    [Fact]
    public async Task HapusItemYangMasihDipakai409()
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var response = await client.DeleteAsync("/api/v1/items/RM-JATI-PAPAN");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        await using var db = fixture.CreateDbContext();
        Assert.True(await db.Items.AnyAsync(i => i.Code == "RM-JATI-PAPAN"));
    }

    [Fact]
    public async Task KartuStok_BatasHariMengikutiWibDanDefaultTigaPuluhHari()
    {
        await using (var db = fixture.CreateDbContext())
        {
            var item = new Item("RM-WIB-1", "Item uji zona waktu", ItemType.RawMaterial, "PCS",
                0, 0, 1, 1, DateTimeOffset.UnixEpoch);
            var warehouse = await db.Warehouses.SingleAsync(w => w.Code == "JPR-BB");
            db.Items.Add(item);
            void Add(string source, DateTimeOffset at) => db.StockMovements.Add(
                new StockMovement(item, warehouse, StockMovementType.Receipt, 1, source, at));
            Add("SEBELUM", new DateTimeOffset(2026, 10, 31, 16, 59, 59, TimeSpan.Zero));
            Add("AWAL", new DateTimeOffset(2026, 10, 31, 17, 0, 0, TimeSpan.Zero));
            Add("AKHIR", new DateTimeOffset(2026, 11, 30, 16, 59, 59, TimeSpan.Zero));
            Add("SESUDAH", new DateTimeOffset(2026, 11, 30, 17, 0, 0, TimeSpan.Zero));
            await db.SaveChangesAsync();
        }

        // 30 November 23.00 UTC sudah 1 Desember di Jepara.
        var clock = new FixedClock(new DateTimeOffset(2026, 11, 30, 23, 0, 0, TimeSpan.Zero));
        using var factory = ApiFactory.Create(fixture, clock);
        using var client = factory.CreateClient();
        const string url = "/api/v1/warehouses/jpr-bb/items/rm-wib-1/stock-card";

        var november = await client.GetFromJsonAsync<JsonElement>(url + "?from=2026-11-01&to=2026-11-30");
        var lastThirtyDays = await client.GetFromJsonAsync<JsonElement>(url);
        var limited = await client.GetFromJsonAsync<JsonElement>(url + "?from=2026-11-01&to=2026-11-30&limit=1");

        Assert.Equal(["AKHIR", "AWAL"], Strings(november, "sourceDocument"));
        Assert.Equal("Receipt", november[0].GetProperty("movementType").GetString());
        // Default 2 November sampai 1 Desember WIB: AWAL (1 November) di luar rentang.
        Assert.Equal(["SESUDAH", "AKHIR"], Strings(lastThirtyDays, "sourceDocument"));
        Assert.Equal(["AKHIR"], Strings(limited, "sourceDocument"));
    }

    [Theory]
    [InlineData("stock-card?limit=0")]
    [InlineData("stock-card?limit=501")]
    [InlineData("stock-card?limit=semua")]
    [InlineData("stock-card?from=kemarin")]
    [InlineData("stock-card?to=9999-12-31")]
    [InlineData("stock-card?to=0001-01-01")]
    [InlineData("stock-card?from=2026-12-02&to=2026-12-01")]
    [InlineData("stock-card?from=2025-01-01&to=2026-12-01")]
    public async Task KartuStok_ParameterSalah400(string suffix)
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/warehouses/JPR-BB/items/RM-SEKRUP-4/" + suffix);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task LaporanNilaiPersediaan_PerGudangDanMenolakKodeTidakSah()
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var rows = await client.GetFromJsonAsync<JsonElement>("/api/v1/reports/inventory-value?warehouseCode=sby-dist");
        var tooLong = await client.GetAsync("/api/v1/reports/inventory-value?warehouseCode=" + new string('A', 25));
        var blank = await client.GetAsync("/api/v1/reports/inventory-value?warehouseCode=%20");

        Assert.Equal(12_125_000m, Assert.Single(rows.EnumerateArray()).GetProperty("totalValue").GetDecimal());
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, blank.StatusCode);
    }

    private async Task<int> CountLinksAsync(string supplierCode, string itemCode)
    {
        await using var db = fixture.CreateDbContext();
        return await db.Suppliers
            .Where(s => s.Code == supplierCode)
            .SelectMany(s => s.ApprovedItems)
            .CountAsync(i => i.Code == itemCode);
    }

    // Menahan kedua request sampai sama-sama selesai membaca, sehingga keduanya pasti menyisipkan.
    private sealed class SaveBarrier(int participants) : SaveChangesInterceptor
    {
        private readonly TaskCompletionSource _allArrived = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private int _arrived;

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData,
            InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            if (Interlocked.Increment(ref _arrived) == participants)
            {
                _allArrived.SetResult();
            }

            await _allArrived.Task.WaitAsync(TimeSpan.FromSeconds(15), cancellationToken);
            return result;
        }
    }
}
