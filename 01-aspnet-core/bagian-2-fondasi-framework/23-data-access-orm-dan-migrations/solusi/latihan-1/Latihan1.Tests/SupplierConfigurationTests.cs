// File: solusi/latihan-1/Latihan1.Tests/SupplierConfigurationTests.cs
using Latihan1.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Latihan1.Tests;

public sealed class SupplierFixture : IAsyncLifetime
{
    public string ConnectionString { get; private set; } = "";

    public async Task InitializeAsync()
    {
        var baseConn = Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
            ?? "Server=localhost,1433;Database=master;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True";
        ConnectionString = new SqlConnectionStringBuilder(baseConn)
        {
            InitialCatalog = $"BelajarM23_L1_{Guid.NewGuid():N}"[..32],
        }.ConnectionString;

        await using var db = CreateDbContext();
        await db.Database.EnsureCreatedAsync();
    }

    public Latihan1DbContext CreateDbContext() =>
        new(new DbContextOptionsBuilder<Latihan1DbContext>().UseSqlServer(ConnectionString).Options);

    public async Task DisposeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }
}

public sealed class SupplierConfigurationTests(SupplierFixture fixture) : IClassFixture<SupplierFixture>
{
    [Fact]
    public async Task BanyakSupplierTanpaNpwp_DiizinkanOlehFilteredIndex()
    {
        await using var db = fixture.CreateDbContext();
        db.Suppliers.AddRange(
            new Supplier("SUP-A", "Bengkel Bubut Kayu Contoh", npwp: null),
            new Supplier("SUP-B", "Pengrajin Rotan Rekaan", npwp: null));

        await db.SaveChangesAsync();

        var saved = await db.Suppliers.CountAsync(s => (s.Code == "SUP-A" || s.Code == "SUP-B") && s.Npwp == null);
        Assert.Equal(2, saved);
    }

    [Fact]
    public async Task NpwpDuplikat_DitolakSqlServer()
    {
        await using var db = fixture.CreateDbContext();
        db.Suppliers.Add(new Supplier("SUP-PKP-1", "PT Kayu Jati Contoh", "0123456789012345"));
        await db.SaveChangesAsync();

        db.Suppliers.Add(new Supplier("SUP-PKP-2", "PT Kayu Duplikat Rekaan", "0123456789012345"));
        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        var sqlEx = Assert.IsType<SqlException>(ex.InnerException);
        Assert.Contains(sqlEx.Number, new[] { 2601, 2627 });
    }

    [Fact]
    public async Task KodeSupplierUnik_DitolakDatabase()
    {
        await using var db = fixture.CreateDbContext();
        db.Suppliers.Add(new Supplier("SUP-KODE", "Supplier Pertama", null));
        await db.SaveChangesAsync();

        db.Suppliers.Add(new Supplier("SUP-KODE", "Supplier Kedua", null));
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task PaymentTermNol_TersimpanNolBukanDefault30()
    {
        await using (var db = fixture.CreateDbContext())
        {
            db.Suppliers.Add(new Supplier("SUP-TUNAI", "Toko Paku Tunai Contoh", npwp: null, paymentTermDays: 0));
            await db.SaveChangesAsync();
        }

        await using var verifyDb = fixture.CreateDbContext();
        var saved = await verifyDb.Suppliers.AsNoTracking().SingleAsync(s => s.Code == "SUP-TUNAI");
        Assert.Equal(0, saved.PaymentTermDays);
    }

    [Fact]
    public async Task DefaultPaymentTerm30DanCheckConstraintNegatifBekerja()
    {
        await using var db = fixture.CreateDbContext();
        var id = Guid.CreateVersion7();

        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO Suppliers (Id, Code, Name) VALUES ({0}, 'SUP-SQL', 'Insert SQL Langsung')",
            id);

        var inserted = await db.Suppliers.AsNoTracking().SingleAsync(s => s.Id == id);
        Assert.Equal(30, inserted.PaymentTermDays);

        var checkEx = await Assert.ThrowsAsync<SqlException>(() =>
            db.Database.ExecuteSqlRawAsync(
                "INSERT INTO Suppliers (Id, Code, Name, PaymentTermDays) VALUES ({0}, 'SUP-NEG', 'Negatif', -5)",
                Guid.CreateVersion7()));
        Assert.Equal(547, checkEx.Number);
    }
}
