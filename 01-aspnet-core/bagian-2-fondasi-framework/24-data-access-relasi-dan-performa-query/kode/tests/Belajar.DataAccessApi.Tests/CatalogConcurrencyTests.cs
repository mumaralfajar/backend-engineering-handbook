// File: tests/Belajar.DataAccessApi.Tests/CatalogConcurrencyTests.cs
using System.Data.Common;
using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class CatalogConcurrencyTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    // Menahan SaveChanges sampai semua request tiba, sehingga keduanya pasti sudah membaca data yang sama.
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

    // Menjalankan perubahan dari "proses lain" tepat sebelum request menyimpan.
    private sealed class BeforeSave(Func<Task> action) : SaveChangesInterceptor
    {
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData,
            InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            await action();
            return result;
        }
    }

    private sealed class UpdateCapture : DbCommandInterceptor
    {
        public List<string> Statements { get; } = [];

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Statements.Add(command.CommandText);
            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private WebApplicationFactory<Program> CreateFactory(Action<IServiceCollection> configure) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:ErpDb", fixture.ConnectionString);
            b.ConfigureTestServices(configure);
        });

    private WebApplicationFactory<Program> CreateFactory(IInterceptor interceptor) =>
        CreateFactory(services => services.ConfigureDbContext<ErpDbContext>(o => o.AddInterceptors(interceptor)));

    private async Task SeedItemAsync(string code)
    {
        await using var db = fixture.CreateDbContext();
        db.Items.Add(new Item(code, "Paku Tembak", ItemType.RawMaterial, "PCS", 1m, 2m, 300m, 4, DateTimeOffset.UnixEpoch));
        await db.SaveChangesAsync();
    }

    private async Task ExecuteSqlAsync(FormattableString sql)
    {
        await using var db = fixture.CreateDbContext();
        await db.Database.ExecuteSqlAsync(sql);
    }

    private static object UpdateBody(string name) =>
        new { name, safetyStock = 1m, reorderPoint = 2m, standardCostIdr = 300m, leadTimeDays = 4 };

    [Fact]
    public async Task DuaPutBersamaan_SatuBerhasilSatu409()
    {
        await SeedItemAsync("RM-PUT-RACE");
        using var factory = CreateFactory(new SaveBarrier(2));
        using var client = factory.CreateClient();

        var responses = await Task.WhenAll(
            client.PutAsJsonAsync("/api/v1/items/RM-PUT-RACE", UpdateBody("Versi A")),
            client.PutAsJsonAsync("/api/v1/items/RM-PUT-RACE", UpdateBody("Versi B")));

        Assert.Equal(
            [HttpStatusCode.OK, HttpStatusCode.Conflict],
            responses.Select(r => r.StatusCode).Order());
        var conflict = responses.Single(r => r.StatusCode == HttpStatusCode.Conflict);
        Assert.Equal("application/problem+json", conflict.Content.Headers.ContentType?.MediaType);
        var winner = responses[0].StatusCode == HttpStatusCode.OK ? "Versi A" : "Versi B";
        await using var db = fixture.CreateDbContext();
        Assert.Equal(winner, (await db.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-PUT-RACE")).Name);
    }

    [Fact]
    public async Task DuaDeleteBersamaan_Satu204Satu404()
    {
        await SeedItemAsync("RM-DEL-RACE");
        using var factory = CreateFactory(new SaveBarrier(2));
        using var client = factory.CreateClient();

        var responses = await Task.WhenAll(
            client.DeleteAsync("/api/v1/items/RM-DEL-RACE"),
            client.DeleteAsync("/api/v1/items/RM-DEL-RACE"));

        Assert.Equal(
            [HttpStatusCode.NoContent, HttpStatusCode.NotFound],
            responses.Select(r => r.StatusCode).Order());
    }

    [Fact]
    public async Task Delete_BarisDiubahProsesLain_Mengembalikan409DanBarisTetapAda()
    {
        await SeedItemAsync("RM-DEL-STALE");
        using var factory = CreateFactory(new BeforeSave(() =>
            ExecuteSqlAsync($"UPDATE Items SET LeadTimeDays = 9 WHERE Code = 'RM-DEL-STALE'")));
        using var client = factory.CreateClient();

        var response = await client.DeleteAsync("/api/v1/items/RM-DEL-STALE");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        await using var db = fixture.CreateDbContext();
        Assert.True(await db.Items.AnyAsync(i => i.Code == "RM-DEL-STALE"));
    }

    [Fact]
    public async Task Put_BarisDihapusProsesLain_Mengembalikan404()
    {
        await SeedItemAsync("RM-PUT-GONE");
        using var factory = CreateFactory(new BeforeSave(() =>
            ExecuteSqlAsync($"DELETE FROM Items WHERE Code = 'RM-PUT-GONE'")));
        using var client = factory.CreateClient();

        var response = await client.PutAsJsonAsync("/api/v1/items/RM-PUT-GONE", UpdateBody("Terlambat"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DuaPostKodeSamaBersamaan_Satu201Satu409()
    {
        using var factory = CreateFactory(new SaveBarrier(2));
        using var client = factory.CreateClient();
        var payload = new
        {
            code = "RM-POST-RACE",
            name = "Mur Tanam",
            itemType = "RawMaterial",
            baseUomCode = "PCS",
            safetyStock = 1m,
            reorderPoint = 2m,
            standardCostIdr = 300m,
            leadTimeDays = 4,
        };

        var responses = await Task.WhenAll(
            client.PostAsJsonAsync("/api/v1/items", payload),
            client.PostAsJsonAsync("/api/v1/items", payload));

        Assert.Equal(
            [HttpStatusCode.Created, HttpStatusCode.Conflict],
            responses.Select(r => r.StatusCode).Order());
        await using var db = fixture.CreateDbContext();
        Assert.Equal(1, await db.Items.CountAsync(i => i.Code == "RM-POST-RACE"));
    }

    [Fact]
    public async Task Put_HanyaMengirimKolomBerubahDanMemakaiTimeProvider()
    {
        await SeedItemAsync("RM-PUT-SQL");
        var now = new DateTimeOffset(2026, 12, 9, 5, 0, 0, TimeSpan.Zero);
        var capture = new UpdateCapture();
        using var factory = CreateFactory(services =>
        {
            services.AddSingleton<TimeProvider>(new FixedTimeProvider(now));
            services.ConfigureDbContext<ErpDbContext>(o => o.AddInterceptors(capture));
        });
        using var client = factory.CreateClient();

        var response = await client.PutAsJsonAsync("/api/v1/items/RM-PUT-SQL", new
        {
            name = "Paku Tembak",
            safetyStock = 7m,
            reorderPoint = 2m,
            standardCostIdr = 300m,
            leadTimeDays = 4,
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var update = Assert.Single(capture.Statements, s => s.Contains("UPDATE [Items]"));
        var setClause = Regex.Match(update, @"UPDATE \[Items\] SET (.+?)\s+OUTPUT", RegexOptions.Singleline).Groups[1].Value;
        Assert.Equal(
            ["SafetyStock", "UpdatedAtUtc"],
            Regex.Matches(setClause, @"\[(\w+)\]").Select(m => m.Groups[1].Value));
        await using var db = fixture.CreateDbContext();
        Assert.Equal(now, (await db.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-PUT-SQL")).UpdatedAtUtc);
    }
}
