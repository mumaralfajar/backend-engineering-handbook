// File: tests/Belajar.DataAccessApi.Tests/CatalogApiTests.cs
using System.Net;
using System.Net.Http.Json;
using Belajar.DataAccessApi.Domain;
using Belajar.DataAccessApi.Endpoints;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class CatalogApiTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>, IDisposable
{
    private readonly WebApplicationFactory<Program> _factory =
        new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.UseSetting("ConnectionStrings:ErpDb", fixture.ConnectionString));

    private HttpClient CreateClient() => _factory.CreateClient();

    public void Dispose() => _factory.Dispose();

    [Fact]
    public async Task HealthEndpoint_Mengembalikan200SaatSqlServerTerjangkau()
    {
        using var client = CreateClient();

        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task GetItems_MemproyeksikanDtoDanMendukungFilterType()
    {
        using var client = CreateClient();

        // Huruf kecil disengaja: filter type tidak peka huruf besar/kecil.
        var items = await client.GetFromJsonAsync<List<ItemResponse>>("/api/v1/items?type=rawmaterial");

        Assert.NotNull(items);
        Assert.All(items, i => Assert.Equal(nameof(ItemType.RawMaterial), i.ItemType));
        var jati = Assert.Single(items, i => i.Code == "RM-JATI-PAPAN");
        Assert.Equal(14_500_000.0000m, jati.StandardCostIdr);
        Assert.Equal(5.0000m, jati.ReorderPoint);
    }

    [Fact]
    public async Task PostItem_MembuatDataLaluMenolakDuplikatDenganProblemDetails409()
    {
        using var client = CreateClient();
        var payload = new
        {
            code = "RM-API-001",
            name = "Engsel Pintu Lemari",
            itemType = nameof(ItemType.RawMaterial),
            baseUomCode = "PCS",
            safetyStock = 40.5000m,
            reorderPoint = 80.2500m,
            standardCostIdr = 12_500.0000m,
            leadTimeDays = 5,
        };

        var created = await client.PostAsJsonAsync("/api/v1/items", payload);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var duplicate = await client.PostAsJsonAsync("/api/v1/items", payload);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal("application/problem+json", duplicate.Content.Headers.ContentType?.MediaType);
        var problem = await duplicate.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(409, problem?.Status);
    }

    [Fact]
    public async Task PutDanDeleteItem_MengubahLaluMenghapusData()
    {
        using var client = CreateClient();
        var postResponse = await client.PostAsJsonAsync("/api/v1/items", new
        {
            code = "RM-CRUD-001",
            name = "Cat Duco Putih",
            itemType = nameof(ItemType.RawMaterial),
            baseUomCode = "LTR",
            safetyStock = 5m,
            reorderPoint = 10m,
            standardCostIdr = 95_000m,
            leadTimeDays = 3,
        });
        Assert.Equal(HttpStatusCode.Created, postResponse.StatusCode);

        var putResponse = await client.PutAsJsonAsync("/api/v1/items/RM-CRUD-001", new
        {
            name = "Cat Duco Putih Doff",
            safetyStock = 8.5000m,
            reorderPoint = 16.0000m,
            standardCostIdr = 98_500.2500m,
            leadTimeDays = 4,
        });
        Assert.Equal(HttpStatusCode.OK, putResponse.StatusCode);
        var updated = await putResponse.Content.ReadFromJsonAsync<ItemResponse>();
        Assert.Equal("Cat Duco Putih Doff", updated?.Name);
        Assert.Equal(16.0000m, updated?.ReorderPoint);

        var deleteResponse = await client.DeleteAsync("/api/v1/items/RM-CRUD-001");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        var getAfterDelete = await client.GetAsync("/api/v1/items/RM-CRUD-001");
        Assert.Equal(HttpStatusCode.NotFound, getAfterDelete.StatusCode);
    }

    [Fact]
    public async Task GetWarehousesDanSuppliers_MengembalikanDataSeed()
    {
        using var client = CreateClient();

        var warehouses = await client.GetFromJsonAsync<List<WarehouseSummary>>("/api/v1/warehouses");
        var suppliers = await client.GetFromJsonAsync<List<SupplierSummary>>("/api/v1/suppliers");

        Assert.NotNull(warehouses);
        Assert.NotNull(suppliers);
        Assert.Contains(warehouses, w => w.Code == "JPR-BB");
        Assert.Contains(warehouses, w => w.Code == "SBY-DIST" && w.IsLegacyManaged);
        Assert.Contains(suppliers, s => s.Code == "SUP-JATI-01" && s.Npwp == "0123456789012345");
        Assert.Contains(suppliers, s => s.Code == "SUP-FIN-02" && s.Npwp is null);
    }

    private sealed record WarehouseSummary(Guid Id, string Code, string Name, string City, bool IsLegacyManaged, bool IsActive);
    private sealed record SupplierSummary(Guid Id, string Code, string Name, string? Npwp, int PaymentTermDays, bool IsActive);
}
