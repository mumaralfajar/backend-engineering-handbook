// File: solusi/latihan-4/Latihan4.Tests/WarehouseApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Latihan4.Tests;

public sealed class WarehouseApiFixture : IAsyncLifetime
{
    private WebApplicationFactory<Program>? _factory;

    public WebApplicationFactory<Program> Factory => _factory!;

    public Task InitializeAsync()
    {
        var baseConn = Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
            ?? "Server=localhost,1433;Database=master;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True";
        var connectionString = new SqlConnectionStringBuilder(baseConn)
        {
            InitialCatalog = $"BelajarM23_L4_{Guid.NewGuid():N}"[..32],
        }.ConnectionString;

        // Test tidak membuat schema sendiri: aplikasi harus bisa jalan di database kosong, seperti `dotnet run`.
        _factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.UseSetting("ConnectionStrings:ErpDb", connectionString));
        return Task.CompletedTask;
    }

    public async Task DisposeAsync()
    {
        using (var scope = Factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<Latihan4DbContext>();
            await db.Database.EnsureDeletedAsync();
        }

        await Factory.DisposeAsync();
    }
}

public sealed class WarehouseApiTests(WarehouseApiFixture fixture) : IClassFixture<WarehouseApiFixture>
{
    private HttpClient CreateClient() => fixture.Factory.CreateClient();

    private static Task<HttpResponseMessage> CreateAsync(HttpClient client, string code) =>
        client.PostAsJsonAsync("/api/v1/warehouses", new { code, name = "Gudang Uji", city = "Jepara", capacityM3 = 10m });

    [Fact]
    public async Task PostWarehouse_MembuatDataDanMenjagaPresisiDecimal()
    {
        using var client = CreateClient();

        var created = await client.PostAsJsonAsync("/api/v1/warehouses", new
        {
            code = "JPR-KILN",
            name = "Gudang Pengeringan Kayu",
            city = "Jepara",
            capacityM3 = 123.4567m,
        });

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var fetched = await client.GetFromJsonAsync<WarehouseDto>("/api/v1/warehouses/JPR-KILN");
        Assert.Equal(123.4567m, fetched?.CapacityM3);
    }

    [Fact]
    public async Task PostWarehouseDuplikat_Mengembalikan409ProblemDetails()
    {
        using var client = CreateClient();
        var payload = new { code = "DUP-WH", name = "Gudang A", city = "Semarang", capacityM3 = 50m };
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/v1/warehouses", payload)).StatusCode);

        var duplicate = await client.PostAsJsonAsync("/api/v1/warehouses", payload);

        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal("application/problem+json", duplicate.Content.Headers.ContentType?.MediaType);
        var problem = await duplicate.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(409, problem?.Status);
    }

    [Fact]
    public async Task PutWarehouse_MemperbaruiKapasitasDanKota()
    {
        using var client = CreateClient();
        await CreateAsync(client, "SBY-BARU");

        var put = await client.PutAsJsonAsync("/api/v1/warehouses/SBY-BARU", new
        {
            name = "Gudang Distribusi Baru",
            city = "Surabaya",
            capacityM3 = 275.8750m,
        });

        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var updated = await client.GetFromJsonAsync<WarehouseDto>("/api/v1/warehouses/SBY-BARU");
        Assert.Equal("Gudang Distribusi Baru", updated?.Name);
        Assert.Equal("Surabaya", updated?.City);
        Assert.Equal(275.8750m, updated?.CapacityM3);
    }

    [Fact]
    public async Task PutWarehouseTidakAda_Mengembalikan404()
    {
        using var client = CreateClient();

        var response = await client.PutAsJsonAsync("/api/v1/warehouses/TIDAK-ADA", new
        {
            name = "Tidak Ada",
            city = "Jepara",
            capacityM3 = 10m,
        });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetDaftar_MengurutkanBerdasarkanKode()
    {
        using var client = CreateClient();
        await CreateAsync(client, "LIST-B");
        await CreateAsync(client, "LIST-A");

        var list = await client.GetFromJsonAsync<List<WarehouseDto>>("/api/v1/warehouses");

        Assert.Equal(["LIST-A", "LIST-B"], list!.Select(w => w.Code).Where(c => c.StartsWith("LIST-")));
    }

    [Fact]
    public async Task Delete_Mengembalikan204Lalu404()
    {
        using var client = CreateClient();
        await CreateAsync(client, "DEL-WH");

        var first = await client.DeleteAsync("/api/v1/warehouses/del-wh");
        var get = await client.GetAsync("/api/v1/warehouses/DEL-WH");
        var second = await client.DeleteAsync("/api/v1/warehouses/DEL-WH");

        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, second.StatusCode);
    }

    [Theory]
    [InlineData("{}", new[] { "capacityM3", "city", "code", "name" })]
    [InlineData("""{"code":"V1","name":"A","capacityM3":1}""", new[] { "city" })]
    [InlineData("""{"code":"V1","name":"   ","city":"Jepara","capacityM3":1}""", new[] { "name" })]
    [InlineData("""{"code":"KODE-YANG-LEBIH-DARI-24-KARAKTER","name":"A","city":"B","capacityM3":1}""", new[] { "code" })]
    [InlineData("""{"code":"GD/01","name":"A","city":"B","capacityM3":1}""", new[] { "code" })]
    [InlineData("""{"code":"..","name":"A","city":"B","capacityM3":1}""", new[] { "code" })]
    [InlineData("""{"code":"JPR–BB","name":"A","city":"B","capacityM3":1}""", new[] { "code" })]
    [InlineData("""{"code":"V1","name":"A","city":"B","capacityM3":-5}""", new[] { "capacityM3" })]
    [InlineData("""{"code":"V1","name":"A","city":"B","capacityM3":1.00001}""", new[] { "capacityM3" })]
    [InlineData("""{"code":"V1","name":"A","city":"B","capacityM3":100000000000000}""", new[] { "capacityM3" })]
    public async Task PostTidakSah_Mengembalikan400(string json, string[] fields)
    {
        using var client = CreateClient();
        var before = await client.GetFromJsonAsync<List<WarehouseDto>>("/api/v1/warehouses");

        var response = await client.PostAsync(
            "/api/v1/warehouses", new StringContent(json, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(fields, problem!.Errors.Keys.Order(StringComparer.Ordinal));
        // Tidak ada baris yang ikut tersimpan, apa pun kodenya.
        Assert.Equal(before, await client.GetFromJsonAsync<List<WarehouseDto>>("/api/v1/warehouses"));
    }

    [Fact]
    public async Task PutTidakSah_Mengembalikan400TanpaMengubahData()
    {
        using var client = CreateClient();
        await CreateAsync(client, "PUT-INVALID");

        var response = await client.PutAsJsonAsync(
            "/api/v1/warehouses/PUT-INVALID", new { name = "", city = "", capacityM3 = -5m });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var saved = await client.GetFromJsonAsync<WarehouseDto>("/api/v1/warehouses/PUT-INVALID");
        Assert.Equal("Gudang Uji", saved?.Name);
        Assert.Equal("Jepara", saved?.City);
        Assert.Equal(10m, saved?.CapacityM3);
    }

    [Fact]
    public async Task JsonRusak_Mengembalikan400()
    {
        using var client = CreateClient();

        var response = await client.PostAsync(
            "/api/v1/warehouses", new StringContent("{bad", Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CheckConstraint_KapasitasNegatifDitolakSqlServer()
    {
        using var client = CreateClient();
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Latihan4DbContext>();

        var ex = await Assert.ThrowsAsync<SqlException>(() => db.Database.ExecuteSqlRawAsync(
            "INSERT INTO Warehouses (Id, Code, Name, City, CapacityM3) VALUES (NEWID(), 'NEG', 'x', 'x', -1)"));

        Assert.Equal(547, ex.Number);
    }

    private sealed record WarehouseDto(Guid Id, string Code, string Name, string City, decimal CapacityM3);
}
