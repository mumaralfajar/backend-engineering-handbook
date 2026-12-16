using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.TransaksiApi.Tests;

public sealed class TransaksiConcurrencyTests
{
    private static WebApplicationFactory<Program> CreateFactory(string dbName) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:ErpTransaksi", $"Data Source={dbName}");
        });

    private static async Task SeedAsync(WebApplicationFactory<Program> factory)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<InventoryDbContext>();
        await db.Database.EnsureDeletedAsync();
        await db.Database.EnsureCreatedAsync();
        db.StockItems.AddRange(
            new StockItem { Id = "JPR-01", Sku = "KAYU-JATI", Quantity = 100, Version = 1 },
            new StockItem { Id = "SBY-01", Sku = "KAYU-JATI", Quantity = 20, Version = 1 }
        );
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Reserve_IdempotencyReplay_DoesNotDeductTwice_AndConflictOnDifferentPayload()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"m25_{Guid.NewGuid():N}.db");
        await using var factory = CreateFactory(dbFile);
        await SeedAsync(factory);
        var client = factory.CreateClient();

        var req1 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/stock/reserve");
        req1.Headers.Add("Idempotency-Key", "idem-100");
        req1.Content = JsonContent.Create(new ReserveStockRequest("JPR-01", 15, 1));
        var res1 = await client.SendAsync(req1);
        Assert.Equal(HttpStatusCode.OK, res1.StatusCode);

        var reqReplay = new HttpRequestMessage(HttpMethod.Post, "/api/v1/stock/reserve");
        reqReplay.Headers.Add("Idempotency-Key", "idem-100");
        reqReplay.Content = JsonContent.Create(new ReserveStockRequest("JPR-01", 15, 1));
        var resReplay = await client.SendAsync(reqReplay);
        var bodyReplay = await resReplay.Content.ReadFromJsonAsync<MutationResult>();
        Assert.Equal(85, bodyReplay!.NewQuantity);

        var reqConflict = new HttpRequestMessage(HttpMethod.Post, "/api/v1/stock/reserve");
        reqConflict.Headers.Add("Idempotency-Key", "idem-100");
        reqConflict.Content = JsonContent.Create(new ReserveStockRequest("JPR-01", 30, 1));
        var resConflict = await client.SendAsync(reqConflict);
        Assert.Equal(HttpStatusCode.Conflict, resConflict.StatusCode);
    }

    [Fact]
    public async Task Reserve_StaleVersion_Returns409Conflict()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"m25_{Guid.NewGuid():N}.db");
        await using var factory = CreateFactory(dbFile);
        await SeedAsync(factory);
        var client = factory.CreateClient();

        var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/stock/reserve");
        req.Headers.Add("Idempotency-Key", "idem-stale");
        req.Content = JsonContent.Create(new ReserveStockRequest("JPR-01", 10, 999));
        var res = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
    }

    [Fact]
    public async Task Transfer_InsufficientStock_RollsBackCleanly()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"m25_{Guid.NewGuid():N}.db");
        await using var factory = CreateFactory(dbFile);
        await SeedAsync(factory);
        var client = factory.CreateClient();

        var failRes = await client.PostAsJsonAsync("/api/v1/stock/transfer", new TransferStockRequest("SBY-01", "JPR-01", 50));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, failRes.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<InventoryDbContext>();
        var sby = await db.StockItems.AsNoTracking().FirstAsync(x => x.Id == "SBY-01");
        Assert.Equal(20, sby.Quantity);
    }
}
