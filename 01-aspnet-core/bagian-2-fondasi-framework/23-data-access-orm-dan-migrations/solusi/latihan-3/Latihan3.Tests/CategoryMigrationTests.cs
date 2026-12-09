// File: solusi/latihan-3/Latihan3.Tests/CategoryMigrationTests.cs
using Latihan3.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Xunit;

namespace Latihan3.Tests;

public sealed class CategoryMigrationFixture : IAsyncLifetime
{
    public string ConnectionString { get; private set; } = "";

    public async Task InitializeAsync()
    {
        var baseConn = Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
            ?? "Server=localhost,1433;Database=master;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True";
        ConnectionString = new SqlConnectionStringBuilder(baseConn)
        {
            InitialCatalog = $"BelajarM23_L3_{Guid.NewGuid():N}"[..32],
        }.ConnectionString;

        await using var db = CreateDbContext();
        await db.Database.MigrateAsync();
    }

    public Latihan3DbContext CreateDbContext() =>
        new(new DbContextOptionsBuilder<Latihan3DbContext>()
            .UseSqlServer(ConnectionString)
            .UseSeeding((ctx, _) => CategorySeeder.Seed(ctx))
            .UseAsyncSeeding((ctx, _, ct) => CategorySeeder.SeedAsync(ctx, ct))
            .Options);

    public async Task DisposeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }
}

public sealed class CategoryMigrationTests(CategoryMigrationFixture fixture)
    : IClassFixture<CategoryMigrationFixture>
{
    [Fact]
    public async Task DuaMigrationBerhasilDiterapkanTanpaPendingChanges()
    {
        await using var db = fixture.CreateDbContext();

        var applied = (await db.Database.GetAppliedMigrationsAsync()).ToList();

        Assert.Equal(2, applied.Count);
        Assert.EndsWith("_InitialCategories", applied[0]);
        Assert.EndsWith("_AddCategoryDescription", applied[1]);
        Assert.False(db.Database.HasPendingModelChanges());
    }

    [Fact]
    public async Task BerhentiDiMigrationPertama_TidakDigagalkanSeeding()
    {
        await using var db = fixture.CreateDbContext();
        db.Database.SetConnectionString(new SqlConnectionStringBuilder(fixture.ConnectionString)
        {
            InitialCatalog = $"BelajarM23_L3_{Guid.NewGuid():N}"[..32],
        }.ConnectionString);
        try
        {
            var migrator = db.GetService<IMigrator>();

            await migrator.MigrateAsync("InitialCategories");
            Assert.Single(await db.Database.GetAppliedMigrationsAsync());

            await migrator.MigrateAsync();
            Assert.Equal(3, await db.Categories.CountAsync());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task BerhentiDiMigrationPertama_JalurSinkron_TidakDigagalkanSeeding()
    {
        // `dotnet ef database update <target>` memakai Migrate sinkron, sehingga yang berjalan UseSeeding.
        await using var db = fixture.CreateDbContext();
        db.Database.SetConnectionString(new SqlConnectionStringBuilder(fixture.ConnectionString)
        {
            InitialCatalog = $"BelajarM23_L3_{Guid.NewGuid():N}"[..32],
        }.ConnectionString);
        try
        {
            var migrator = db.GetService<IMigrator>();

            migrator.Migrate("InitialCategories");
            Assert.Single(db.Database.GetAppliedMigrations());

            migrator.Migrate();
            Assert.Equal(3, db.Categories.Count());
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task SeedingSinkronDanAsinkronIdempoten()
    {
        await using var db = fixture.CreateDbContext();

        CategorySeeder.Seed(db);
        await CategorySeeder.SeedAsync(db, CancellationToken.None);

        Assert.Equal(3, await db.Categories.CountAsync());
    }

    [Fact]
    public async Task KolomDescriptionDitambahkanOlehMigrationKedua()
    {
        await using var db = fixture.CreateDbContext();

        var kursi = await db.Categories.AsNoTracking().SingleAsync(c => c.Code == "KURSI-MKN");
        Assert.Equal("Kursi makan kayu jati dan rotan.", kursi.Description);
    }
}
