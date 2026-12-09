// File: tests/Belajar.DataAccessApi.Tests/CatalogValidationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Belajar.DataAccessApi.Domain;
using Belajar.DataAccessApi.Endpoints;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

// Input client yang tidak sah harus dijawab 4xx, bukan 500 atau diam-diam disimpan.
public sealed class CatalogValidationTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>, IDisposable
{
    private readonly WebApplicationFactory<Program> _factory = new WebApplicationFactory<Program>()
        .WithWebHostBuilder(b => b.UseSetting("ConnectionStrings:ErpDb", fixture.ConnectionString));

    public void Dispose() => _factory.Dispose();

    private static Dictionary<string, object?> ValidItem(string code) => new()
    {
        ["code"] = code,
        ["name"] = "Dowel Kayu 8mm",
        ["itemType"] = "RawMaterial",
        ["baseUomCode"] = "PCS",
        ["safetyStock"] = 1m,
        ["reorderPoint"] = 2m,
        ["standardCostIdr"] = 500m,
        ["leadTimeDays"] = 3,
    };

    private async Task<int> CountItemsAsync()
    {
        await using var db = fixture.CreateDbContext();
        return await db.Items.CountAsync();
    }

    public static TheoryData<string, object?> NilaiTidakSah => new()
    {
        { "code", "   " },
        { "code", new string('K', 33) },
        { "code", "KAYU-É1" },
        { "code", "RM–JATI" }, // tanda pisah panjang hasil salin dari dokumen
        { "code", "RM/01" },
        { "code", ".." },
        { "code", "RM?01" },
        { "code", "RM#01" },
        { "name", null },
        { "name", new string('n', 151) },
        { "baseUomCode", new string('U', 17) },
        { "safetyStock", -1m },
        { "safetyStock", 100_000_000_000_000m },
        { "safetyStock", 1.23456789m },
        { "reorderPoint", 100_000_000_000_000m },
        { "standardCostIdr", 1_000_000_000_000_000m },
        { "standardCostIdr", 0.00009m },
        { "leadTimeDays", -1 },
    };

    [Theory]
    [MemberData(nameof(NilaiTidakSah))]
    public async Task Post_NilaiTidakSah_Mengembalikan400PadaFieldTersebut(string field, object? value)
    {
        using var client = _factory.CreateClient();
        var payload = ValidItem("RM-INVALID");
        payload[field] = value;
        var before = await CountItemsAsync();

        var response = await client.PostAsJsonAsync("/api/v1/items", payload);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal([field], problem!.Errors.Keys);
        Assert.Equal(before, await CountItemsAsync());
    }

    [Fact]
    public async Task Post_NilaiTepatDiBatas_TersimpanUtuh()
    {
        using var client = _factory.CreateClient();
        var code = new string('B', 32);
        var payload = ValidItem($"  {code}  ");
        payload["name"] = new string('n', 150);
        payload["baseUomCode"] = new string('U', 16);
        payload["safetyStock"] = 99_999_999_999_999.9999m;
        payload["reorderPoint"] = 1.50000m; // nol di belakang tidak menambah presisi
        payload["standardCostIdr"] = 999_999_999_999_999.9999m;

        var response = await client.PostAsJsonAsync("/api/v1/items", payload);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var saved = await client.GetFromJsonAsync<ItemResponse>($"/api/v1/items/{code}");
        Assert.Equal(99_999_999_999_999.9999m, saved!.SafetyStock);
        Assert.Equal(1.5m, saved.ReorderPoint);
        Assert.Equal(999_999_999_999_999.9999m, saved.StandardCostIdr);
        Assert.Equal(150, saved.Name.Length);
        Assert.Equal(16, saved.BaseUomCode.Length);
    }

    [Fact]
    public async Task Post_KodeDenganTandaYangDiizinkan_BisaDibacaLewatLocation()
    {
        using var client = _factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/v1/items", ValidItem("rm-jati_8.5mm"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal("/api/v1/items/RM-JATI_8.5MM", response.Headers.Location?.OriginalString);
        var saved = await client.GetFromJsonAsync<ItemResponse>(response.Headers.Location);
        Assert.Equal("RM-JATI_8.5MM", saved!.Code);
    }

    [Fact]
    public async Task Post_ObjectKosong_MelaporkanSemuaFieldWajib()
    {
        using var client = _factory.CreateClient();
        var before = await CountItemsAsync();

        var response = await client.PostAsJsonAsync("/api/v1/items", new { });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(
            ["baseUomCode", "code", "itemType", "leadTimeDays", "name", "reorderPoint", "safetyStock", "standardCostIdr"],
            problem!.Errors.Keys.Order(StringComparer.Ordinal));
        Assert.Equal(before, await CountItemsAsync());
    }

    [Fact]
    public async Task Put_FieldHilangAtauTerlaluPanjang_Mengembalikan400TanpaMengubahData()
    {
        using var client = _factory.CreateClient();

        var empty = await client.PutAsJsonAsync("/api/v1/items/RM-JATI-PAPAN", new { });
        var tooLong = await client.PutAsJsonAsync("/api/v1/items/RM-JATI-PAPAN", new
        {
            name = new string('n', 151),
            safetyStock = 1m,
            reorderPoint = 2m,
            standardCostIdr = 500m,
            leadTimeDays = 3,
        });

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        var problem = await empty.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(
            ["leadTimeDays", "name", "reorderPoint", "safetyStock", "standardCostIdr"],
            problem!.Errors.Keys.Order(StringComparer.Ordinal));
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);

        await using var db = fixture.CreateDbContext();
        var item = await db.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-JATI-PAPAN");
        Assert.Equal("Papan Kayu Jati Kering", item.Name);
        Assert.Equal(14, item.LeadTimeDays);
    }

    [Theory]
    [InlineData("0")] // angka yang cocok dengan anggota enum pun ditolak
    [InlineData("99")]
    [InlineData("\"99\"")]
    [InlineData("\"TidakAda\"")]
    [InlineData("\"SemiFinished,FinishedGood\"")]
    [InlineData("\"RawMaterial,SemiFinished\"")] // gabungan bernilai 1, sama dengan SemiFinished
    public async Task Post_ItemTypeDiLuarEnum_Mengembalikan400(string itemTypeJson)
    {
        using var client = _factory.CreateClient();
        var json = $$"""
            {"code":"RM-ENUM","name":"x","itemType":{{itemTypeJson}},"baseUomCode":"PCS",
             "safetyStock":1,"reorderPoint":2,"standardCostIdr":3,"leadTimeDays":4}
            """;
        var before = await CountItemsAsync();

        var response = await client.PostAsync(
            "/api/v1/items", new StringContent(json, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(before, await CountItemsAsync());
    }

    [Theory]
    [InlineData("{bad", "application/json", HttpStatusCode.BadRequest)]
    [InlineData("", "application/json", HttpStatusCode.BadRequest)]
    [InlineData("null", "application/json", HttpStatusCode.BadRequest)]
    [InlineData("code=RM-FORM", "text/plain", HttpStatusCode.UnsupportedMediaType)]
    public async Task Post_BodyTidakTerbaca_MempertahankanStatus4xxDiDevelopment(
        string body, string mediaType, HttpStatusCode expected)
    {
        using var client = _factory.CreateClient();

        var response = await client.PostAsync("/api/v1/items", new StringContent(body, Encoding.UTF8, mediaType));

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData("99")]
    [InlineData("TidakAda")]
    [InlineData("1")]
    [InlineData("RawMaterial,SemiFinished")]
    public async Task GetItems_FilterTypeDiLuarEnum_Mengembalikan400(string type)
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/v1/items?type={type}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
