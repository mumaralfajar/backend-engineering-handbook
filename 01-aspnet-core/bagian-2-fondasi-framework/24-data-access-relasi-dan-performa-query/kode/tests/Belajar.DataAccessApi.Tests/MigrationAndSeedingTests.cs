// File: tests/Belajar.DataAccessApi.Tests/MigrationAndSeedingTests.cs
using System.Text.RegularExpressions;
using Belajar.DataAccessApi.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class MigrationAndSeedingTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private sealed record ColumnMetadata(
        string ColumnName,
        string DataType,
        int? MaxLength,
        byte? Precision,
        int? Scale);

    [Fact]
    public async Task MigrateAsync_MenerapkanEmpatMigrationDanModelSinkron()
    {
        await using var db = fixture.CreateDbContext();

        var applied = (await db.Database.GetAppliedMigrationsAsync()).ToList();
        var pending = (await db.Database.GetPendingMigrationsAsync()).ToList();

        Assert.Equal(4, applied.Count);
        Assert.EndsWith("_InitialCreate", applied[0]);
        Assert.EndsWith("_AddItemReorderPoint", applied[1]);
        Assert.EndsWith("_AddPurchasingAndInventory", applied[2]);
        Assert.EndsWith("_AddStockCardIndex", applied[3]);
        Assert.Empty(pending);
        Assert.False(db.Database.HasPendingModelChanges());
    }

    [Fact]
    public async Task Seeding_IdempotenKetikaDipanggilUlangSinkronDanAsinkron()
    {
        await using var db = fixture.CreateDbContext();

        ErpSeedData.Seed(db);
        await ErpSeedData.SeedAsync(db, CancellationToken.None);
        ErpSeedData.Seed(db);

        Assert.Equal(2, await db.Warehouses.CountAsync());
        Assert.Equal(2, await db.Suppliers.CountAsync());
        Assert.Equal(4, await db.Items.CountAsync());
        await AssertSeedCountsAsync(db);
    }

    private static async Task AssertSeedCountsAsync(ErpDbContext db)
    {
        Assert.Equal(3, await db.PurchaseOrders.CountAsync());
        Assert.Equal(5, await db.PurchaseOrders.SelectMany(o => o.Lines).CountAsync());
        Assert.Equal(3, await db.Suppliers.SelectMany(s => s.Contacts).CountAsync());
        Assert.Equal(3, await db.Suppliers.SelectMany(s => s.ApprovedItems).CountAsync());
        Assert.Equal(2, await db.Boms.CountAsync());
        Assert.Equal(3, await db.StockBalances.CountAsync());
        Assert.Equal(3, await db.StockMovements.CountAsync());
    }

    [Fact]
    public async Task UpgradeDariSkemaModul23_SeedMelengkapiSupplierLamaTanpaDuplikat()
    {
        await using var db = new ErpDbContextFactory().CreateDbContext([]);
        db.Database.SetConnectionString(SiblingConnectionString());
        try
        {
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync("AddItemReorderPoint");
            await db.Database.ExecuteSqlAsync(
                $"INSERT INTO Suppliers (Id, Code, Name) VALUES (NEWID(), 'SUP-JATI-01', 'Baris dari modul 23')");

            await migrator.MigrateAsync();
            await migrator.MigrateAsync();

            Assert.Equal(2, await db.Suppliers.CountAsync());
            await AssertSeedCountsAsync(db);
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task ModelSnapshot_MencatatTipeDanPresisiSqlServer()
    {
        await using var db = fixture.CreateDbContext();

        var columns = await db.Database.SqlQueryRaw<ColumnMetadata>(
            """
            SELECT
                COLUMN_NAME AS ColumnName,
                DATA_TYPE AS DataType,
                CHARACTER_MAXIMUM_LENGTH AS MaxLength,
                NUMERIC_PRECISION AS [Precision],
                NUMERIC_SCALE AS [Scale]
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_NAME = 'Items'
            """)
            .ToDictionaryAsync(c => c.ColumnName);

        Assert.Equal("decimal", columns["SafetyStock"].DataType);
        Assert.Equal((byte)18, columns["SafetyStock"].Precision);
        Assert.Equal(4, columns["SafetyStock"].Scale);

        Assert.Equal("decimal", columns["ReorderPoint"].DataType);
        Assert.Equal((byte)18, columns["ReorderPoint"].Precision);
        Assert.Equal(4, columns["ReorderPoint"].Scale);

        Assert.Equal("decimal", columns["StandardCostIdr"].DataType);
        Assert.Equal((byte)19, columns["StandardCostIdr"].Precision);
        Assert.Equal(4, columns["StandardCostIdr"].Scale);

        Assert.Equal("nvarchar", columns["ItemType"].DataType);
        Assert.Equal(32, columns["ItemType"].MaxLength);

        Assert.Equal("timestamp", columns["RowVersion"].DataType);
    }

    // Database kedua milik satu test, dengan nama unik di server yang sama.
    private string SiblingConnectionString() =>
        new SqlConnectionStringBuilder(fixture.ConnectionString)
        {
            InitialCatalog = $"BelajarModul24_Test_{Guid.NewGuid():N}"[..32],
        }.ConnectionString;

    [Fact]
    public async Task DesignTimeFactory_MigrateSinkron_MemuatDataSeed()
    {
        // Jalur yang dipakai `dotnet ef database update`: factory, ganti connection string, lalu Migrate().
        await using var db = new ErpDbContextFactory().CreateDbContext([]);
        db.Database.SetConnectionString(SiblingConnectionString());
        try
        {
            db.Database.Migrate();

            Assert.Equal(2, db.Warehouses.Count());
            Assert.Equal(2, db.Suppliers.Count());
            Assert.Equal(4, db.Items.Count());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task RegistrasiAplikasi_MemuatSeedingDanRetry()
    {
        var connectionString = SiblingConnectionString();
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.UseSetting("ConnectionStrings:ErpDb", connectionString));
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ErpDbContext>();
        try
        {
            await db.Database.MigrateAsync();

            Assert.True(db.Database.CreateExecutionStrategy().RetriesOnFailure);
            Assert.Equal(4, await db.Items.CountAsync());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task MigrationKedua_PadaTabelBerisiData_MengisiReorderPointNol()
    {
        await using var db = new ErpDbContextFactory().CreateDbContext([]);
        db.Database.SetConnectionString(SiblingConnectionString());
        try
        {
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync("InitialCreate");
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO Items (Id, Code, Name, ItemType, BaseUomCode, SafetyStock, StandardCostIdr, LeadTimeDays, CreatedAtUtc)
                VALUES (NEWID(), 'RM-LAMA', 'Baris sebelum upgrade', 'RawMaterial', 'PCS', 1, 100, 1, SYSUTCDATETIME())
                """);

            await migrator.MigrateAsync();

            var old = await db.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-LAMA");
            Assert.Equal(0m, old.ReorderPoint);

            // Turun ke migration kosong juga tidak boleh digagalkan oleh seeding.
            await migrator.MigrateAsync("0");
            Assert.Empty(await db.Database.GetAppliedMigrationsAsync());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task MigrateSinkronKeTarget_TidakDigagalkanSeeding()
    {
        // `dotnet ef database update <target>` memakai Migrate sinkron, sehingga yang berjalan UseSeeding.
        await using var db = new ErpDbContextFactory().CreateDbContext([]);
        db.Database.SetConnectionString(SiblingConnectionString());
        try
        {
            var migrator = db.GetService<IMigrator>();

            migrator.Migrate("InitialCreate");
            Assert.Single(db.Database.GetAppliedMigrations());

            migrator.Migrate();
            Assert.Equal(4, db.Items.Count());

            migrator.Migrate("0");
            Assert.Empty(db.Database.GetAppliedMigrations());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task ScriptIdempoten_DijalankanDuaKali_TetapEmpatMigration()
    {
        await using var db = new ErpDbContextFactory().CreateDbContext([]);
        var script = db.GetService<IMigrator>().GenerateScript(options: MigrationsSqlGenerationOptions.Idempotent);
        var batches = Regex.Split(script, @"^GO\s*$", RegexOptions.Multiline)
            .Where(b => !string.IsNullOrWhiteSpace(b))
            .ToList();
        db.Database.SetConnectionString(SiblingConnectionString());
        var creator = db.GetService<IRelationalDatabaseCreator>();
        await creator.CreateAsync();
        try
        {
            for (var run = 0; run < 2; run++)
            {
                foreach (var batch in batches)
                {
                    await db.Database.ExecuteSqlRawAsync(batch.Replace("{", "{{").Replace("}", "}}"));
                }
            }

            Assert.Equal(4, (await db.Database.GetAppliedMigrationsAsync()).Count());
            // Script SQL tidak menjalankan UseSeeding.
            Assert.Equal(0, await db.Items.CountAsync());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }
}
