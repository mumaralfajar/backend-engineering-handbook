// File: tests/Belajar.DataAccessApi.Tests/PurchaseOrderApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class PurchaseOrderApiTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private static JsonObject ValidOrder(string number) => new()
    {
        ["number"] = number,
        ["supplierCode"] = "sup-fin-02",
        ["warehouseCode"] = "jpr-bb",
        ["orderDate"] = "2025-03-01",
        ["shipTo"] = new JsonObject { ["street"] = "Jalan Uji 1", ["city"] = "Jepara", ["postalCode"] = "59400" },
        ["lines"] = new JsonArray(Line("rm-sekrup-4", 10.5m, 250.25m), Line("RM-JATI-PAPAN", 0.0001m, 5000m)),
    };

    private static JsonObject Line(string itemCode, decimal quantity, decimal unitPrice) =>
        new() { ["itemCode"] = itemCode, ["quantity"] = quantity, ["unitPrice"] = unitPrice };

    private static async Task<JsonElement> JsonAsync(HttpClient client, string url) =>
        await client.GetFromJsonAsync<JsonElement>(url);

    private static string[] Numbers(JsonElement page) =>
        [.. page.GetProperty("items").EnumerateArray().Select(o => o.GetProperty("number").GetString()!)];

    [Fact]
    public async Task Daftar_TerurutTerpaginasiDanBisaDifilter()
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();
        const string seeded = "/api/v1/purchase-orders?from=2026-11-01&to=2026-12-08";

        var first = await JsonAsync(client, seeded + "&pageSize=2");
        var second = await JsonAsync(client, seeded + "&pageSize=2&page=2");
        var byNumber = await JsonAsync(client, seeded + "&sort=number&supplierCode=sup-jati-01&status=issued");

        Assert.Equal(["PO/JRF/2026/12/00001", "PO/JRF/2026/11/00002"], Numbers(first));
        Assert.Equal(["PO/JRF/2026/11/00001"], Numbers(second));
        Assert.Equal(3, first.GetProperty("totalCount").GetInt32());
        Assert.Equal(["PO/JRF/2026/11/00001", "PO/JRF/2026/12/00001"], Numbers(byNumber));
        var order = byNumber.GetProperty("items")[0];
        Assert.Equal("Issued", order.GetProperty("status").GetString());
        Assert.Equal(3, order.GetProperty("lineCount").GetInt32());
        Assert.Equal(60_450_000m, order.GetProperty("totalAmount").GetDecimal());
    }

    [Fact]
    public async Task Daftar_MengirimDuaCommandDanDetailSatuCommand()
    {
        var sql = new SqlRecorder();
        using var factory = ApiFactory.Create(fixture, interceptors: sql);
        using var client = factory.CreateClient();

        var page = await JsonAsync(client, "/api/v1/purchase-orders");
        Assert.Equal(2, sql.Commands.Count); // COUNT dan satu halaman

        sql.Clear();
        var id = page.GetProperty("items")[0].GetProperty("id").GetGuid();
        await JsonAsync(client, $"/api/v1/purchase-orders/{id}");
        Assert.Single(sql.Commands);
    }

    [Theory]
    [InlineData("page=0", "page")]
    [InlineData("page=-1", "page")]
    [InlineData("page=abc", "page")]
    [InlineData("page=2147483647", "page")]
    [InlineData("pageSize=0", "pageSize")]
    [InlineData("pageSize=101", "pageSize")]
    [InlineData("status=Terbit", "status")]
    [InlineData("status=1", "status")]
    [InlineData("status=Draft,Issued", "status")]
    [InlineData("status=", "status")]
    [InlineData("sort=totalAmount", "sort")]
    [InlineData("from=2026-13-01", "from")]
    [InlineData("from=09/12/2026", "from")]
    [InlineData("to=9999-12-31", "to")]
    [InlineData("from=2026-12-02&to=2026-12-01", "to")]
    public async Task Daftar_ParameterSalahDijawab400(string query, string field)
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/purchase-orders?" + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Contains(field, problem!.Errors.Keys);
    }

    [Theory]
    [InlineData("0199a000-0000-7000-8000-000000000000")]
    [InlineData("bukan-guid")]
    public async Task Detail_IdTidakAda404(string id)
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var response = await client.GetAsync($"/api/v1/purchase-orders/{id}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Buat_MenyimpanHeaderDanBarisLaluMenolakNomorYangSama()
    {
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 9, 3, 0, 0, TimeSpan.Zero));
        using var factory = ApiFactory.Create(fixture, clock);
        using var client = factory.CreateClient();

        var created = await client.PostAsJsonAsync("/api/v1/purchase-orders", ValidOrder("po/uji/1"));

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var detail = await JsonAsync(client, created.Headers.Location!.OriginalString);
        Assert.Equal("PO/UJI/1", detail.GetProperty("number").GetString());
        Assert.Equal("Draft", detail.GetProperty("status").GetString());
        Assert.Equal("Jepara", detail.GetProperty("shipTo").GetProperty("city").GetString());
        // 10,5 x 250,25 = 2627,625 -> 2628 dan 0,0001 x 5000 = 0,5 -> 1 (AwayFromZero, per baris).
        Assert.Equal([2628m, 1m],
            detail.GetProperty("lines").EnumerateArray().Select(l => l.GetProperty("amount").GetDecimal()));
        Assert.Equal(2629m, detail.GetProperty("totalAmount").GetDecimal());
        await using (var db = fixture.CreateDbContext())
        {
            Assert.Equal(clock.GetUtcNow(), (await db.PurchaseOrders.SingleAsync(o => o.Number == "PO/UJI/1")).CreatedAtUtc);
        }

        var duplicate = await client.PostAsJsonAsync("/api/v1/purchase-orders", ValidOrder("PO/UJI/1"));
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    public static TheoryData<string, string, string> InvalidOrders() => new()
    {
        { "number", "\"" + new string('A', 33) + "\"", "number" },
        { "number", "\"PO 1\"", "number" },
        { "number", "null", "number" },
        { "supplierCode", "\"SUP-TIDAK-ADA\"", "supplierCode" },
        { "warehouseCode", "\"GDG-TIDAK-ADA\"", "warehouseCode" },
        { "orderDate", "\"01-03-2025\"", "orderDate" },
        { "orderDate", "null", "orderDate" },
        { "shipTo", "null", "shipTo.city" },
        { "shipTo", $$"""{"street":"{{new string('a', 201)}}","city":"x","postalCode":"1"}""", "shipTo.street" },
        { "shipTo", $$"""{"street":"a","city":"{{new string('a', 81)}}","postalCode":"1"}""", "shipTo.city" },
        { "shipTo", """{"street":"a","city":"b","postalCode":"12345678901"}""", "shipTo.postalCode" },
        { "lines", "[]", "lines" },
        { "lines", "[null]", "lines" },
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":0,"unitPrice":1}]""", "lines" },
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":-1,"unitPrice":1}]""", "lines" },
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":1.00001,"unitPrice":1}]""", "lines" },
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":1000001,"unitPrice":1}]""", "lines" },
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":1,"unitPrice":-1}]""", "lines" },
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":1}]""", "lines" },
        { "lines", """[{"itemCode":"TIDAK-ADA","quantity":1,"unitPrice":1}]""", "lines" },
        // Setiap nilai sah, tetapi totalnya tidak muat di decimal(19,4).
        { "lines", """[{"itemCode":"RM-SEKRUP-4","quantity":1000000,"unitPrice":1000000000}]""", "lines" },
    };

    [Theory]
    [MemberData(nameof(InvalidOrders))]
    public async Task Buat_InputSalahDijawab400TanpaMenyimpan(string property, string json, string field)
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();
        var order = ValidOrder("PO/SALAH/1");
        order[property] = JsonNode.Parse(json);
        await using var db = fixture.CreateDbContext();
        var before = await db.PurchaseOrders.CountAsync(o => o.Number == "PO/SALAH/1" || o.Number.StartsWith("AAA"));

        var response = await client.PostAsJsonAsync("/api/v1/purchase-orders", order);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Contains(field, problem!.Errors.Keys);
        Assert.Equal(before, await db.PurchaseOrders.CountAsync(o => o.Number == "PO/SALAH/1" || o.Number.StartsWith("AAA")));
    }

    [Theory]
    [InlineData("{rusak")]
    [InlineData("""{"lines":[{"quantity":"banyak"}]}""")]
    public async Task Buat_JsonTidakTerbaca400(string body)
    {
        using var factory = ApiFactory.Create(fixture);
        using var client = factory.CreateClient();

        var response = await client.PostAsync(
            "/api/v1/purchase-orders", new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
