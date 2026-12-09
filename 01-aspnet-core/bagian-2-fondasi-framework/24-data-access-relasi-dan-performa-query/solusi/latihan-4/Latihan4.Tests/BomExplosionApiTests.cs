// File: solusi/latihan-4/Latihan4.Tests/BomExplosionApiTests.cs
using System.Data.Common;
using System.Net;
using System.Text.Json;
using Latihan4.Api;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Latihan4.Tests;

public sealed class CommandCounter : DbCommandInterceptor
{
    public int Count { get; private set; }

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command,
        CommandEventData eventData,
        InterceptionResult<DbDataReader> result,
        CancellationToken cancellationToken = default)
    {
        Count++;
        return ValueTask.FromResult(result);
    }
}

public sealed class BomExplosionApiTests : IAsyncLifetime
{
    private readonly string _connectionString = new SqlConnectionStringBuilder(
        Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
        ?? "Server=localhost,1433;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True")
    {
        InitialCatalog = $"BelajarModul24_L4_{Guid.NewGuid():N}"[..32],
    }.ConnectionString;

    private readonly CommandCounter _counter = new();
    private WebApplicationFactory<Program> _factory = null!;
    private HttpClient _client = null!;

    private Latihan4DbContext CreateDbContext() =>
        new(new DbContextOptionsBuilder<Latihan4DbContext>().UseSqlServer(_connectionString).Options);

    public async Task InitializeAsync()
    {
        await using (var db = CreateDbContext())
        {
            await db.Database.EnsureCreatedAsync();
            // Kursi memakai rangka dan sekrup, rangka juga memakai sekrup.
            await AddAsync(db, "KURSI", "RANGKA", 1m, 0m);
            await AddAsync(db, "KURSI", "SEKRUP", 8m, 0m);
            await AddAsync(db, "RANGKA", "KAYU", 0.5m, 0.1m);
            await AddAsync(db, "RANGKA", "SEKRUP", 12m, 0m);
            await AddAsync(db, "PUTAR-A", "PUTAR-B", 1m, 0m);
            await AddAsync(db, "PUTAR-B", "PUTAR-A", 1m, 0m);
            await AddAsync(db, "BESAR-1", "BESAR-2", 99_999_999_999m, 0m);
            await AddAsync(db, "BESAR-2", "BESAR-3", 99_999_999_999m, 0m);
            // Rantai 22 item: DALAM-0 membutuhkan DALAM-1, dan seterusnya.
            for (var i = 0; i < 21; i++)
            {
                await AddAsync(db, $"DALAM-{i}", $"DALAM-{i + 1}", 1m, 0m);
            }
        }

        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            // Bukan Development, agar DemoData tidak menjalankan query tambahan saat startup.
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:Latihan4", _connectionString);
            builder.ConfigureTestServices(services =>
                services.ConfigureDbContext<Latihan4DbContext>(o => o.AddInterceptors(_counter)));
        });
        _client = _factory.CreateClient();
    }

    public async Task DisposeAsync()
    {
        _client.Dispose();
        await _factory.DisposeAsync();
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }

    private static async Task AddAsync(
        Latihan4DbContext db, string parent, string component, decimal quantity, decimal scrap)
    {
        async Task<int> IdAsync(string code)
        {
            var item = await db.Items.SingleOrDefaultAsync(i => i.Code == code);
            if (item is null)
            {
                db.Items.Add(item = new Item { Code = code });
                await db.SaveChangesAsync();
            }

            return item.Id;
        }

        db.BomComponents.Add(new BomComponent
        {
            ParentItemId = await IdAsync(parent), ComponentItemId = await IdAsync(component),
            QuantityPer = quantity, ScrapFactor = scrap,
        });
        await db.SaveChangesAsync();
    }

    private async Task<(string Code, decimal Quantity)[]> MaterialsAsync(string url)
    {
        using var json = JsonDocument.Parse(await _client.GetStringAsync(url));
        return
        [
            .. json.RootElement.GetProperty("materials").EnumerateArray()
                .Select(m => (m.GetProperty("code").GetString()!, m.GetProperty("quantity").GetDecimal())),
        ];
    }

    [Fact]
    public async Task MenjumlahkanDaunDariSemuaJalurDalamDuaCommand()
    {
        var materials = await MaterialsAsync("/api/v1/items/kursi/material-requirements?quantity=10");

        // Kayu 10 x 1 x 0,5 x 1,1 = 5,5. Sekrup 10 x 8 + 10 x 12 = 200.
        Assert.Equal([("KAYU", 5.5m), ("SEKRUP", 200m)], materials);
        Assert.Equal(2, _counter.Count);
    }

    [Theory]
    [InlineData("PUTAR-A")]
    [InlineData("DALAM-0")]
    [InlineData("BESAR-1")]
    public async Task BomYangTidakBisaDiurai422(string code)
    {
        var response = await _client.GetAsync($"/api/v1/items/{code}/material-requirements?quantity=1000000");

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
    }

    [Fact]
    public async Task DuaPuluhTingkatMasihDiterima()
    {
        var materials = await MaterialsAsync("/api/v1/items/DALAM-1/material-requirements");

        Assert.Equal([("DALAM-21", 1m)], materials);
    }

    [Theory]
    [InlineData("TIDAK-ADA")]
    [InlineData("KAYU")]
    public async Task ItemTanpaBom404(string code)
    {
        var response = await _client.GetAsync($"/api/v1/items/{code}/material-requirements");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-1")]
    [InlineData("1,5")]
    [InlineData("abc")]
    [InlineData("1e3")]
    [InlineData("1.00001")]
    [InlineData("1000001")]
    [InlineData("99999999999999999999999999999999")]
    [InlineData("")]
    public async Task QuantityTidakSah400(string quantity)
    {
        var response = await _client.GetAsync(
            $"/api/v1/items/KURSI/material-requirements?quantity={Uri.EscapeDataString(quantity)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
