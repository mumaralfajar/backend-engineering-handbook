// File: tests/Belajar.DataAccessApi.Tests/ConfigurationAndConstraintsTests.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class ConfigurationAndConstraintsTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    [Fact]
    public async Task PresisiDecimal_TidakTerpotongSaatDisimpanDanDibaca()
    {
        var now = new DateTimeOffset(2026, 12, 9, 1, 0, 0, TimeSpan.Zero);
        await using (var db = fixture.CreateDbContext())
        {
            db.Items.Add(new Item(
                "RM-PRESISI-1",
                "Sekrup Stainless 4cm",
                ItemType.RawMaterial,
                "KG",
                safetyStock: 12.3456m,
                reorderPoint: 25.4321m,
                standardCostIdr: 1_234_567.8912m,
                leadTimeDays: 7,
                now));
            await db.SaveChangesAsync();
        }

        await using var verifyDb = fixture.CreateDbContext();
        var saved = await verifyDb.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-PRESISI-1");

        Assert.Equal(12.3456m, saved.SafetyStock);
        Assert.Equal(25.4321m, saved.ReorderPoint);
        Assert.Equal(1_234_567.8912m, saved.StandardCostIdr);
    }

    [Fact]
    public async Task ItemType_DisimpanSebagaiTeksDiSqlServer()
    {
        await using var db = fixture.CreateDbContext();

        var rawType = await db.Database
            .SqlQueryRaw<string>("SELECT ItemType AS [Value] FROM Items WHERE Code = 'RM-JATI-PAPAN'")
            .SingleAsync();

        Assert.Equal("RawMaterial", rawType);
    }

    [Fact]
    public async Task KodeUnik_DitolakDatabaseDenganSqlError2601Atau2627()
    {
        await using var db = fixture.CreateDbContext();
        db.Items.Add(new Item(
            "RM-JATI-PAPAN",
            "Duplikat Papan Jati",
            ItemType.RawMaterial,
            "M3",
            1m,
            2m,
            100_000m,
            5,
            DateTimeOffset.UtcNow));

        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.True(SqlServerErrors.IsUniqueViolation(ex));
    }

    [Fact]
    public async Task FilteredUniqueIndex_SupplierNpwp_MembolehkanBanyakNullTetapiMenolakDuplikat()
    {
        await using var db = fixture.CreateDbContext();
        // SUP-FIN-02 dari seed sudah bernilai NULL; tambahan supplier tanpa NPWP tetap sah.
        db.Suppliers.Add(new Supplier("SUP-NONPKP-1", "Bengkel Bubut Kayu Contoh", npwp: null));
        db.Suppliers.Add(new Supplier("SUP-NONPKP-2", "Pengrajin Rotan Rekaan", npwp: null));
        await db.SaveChangesAsync();

        // NPWP 0123456789012345 sudah dipakai SUP-JATI-01 dari seed.
        db.Suppliers.Add(new Supplier("SUP-DUP-NPWP", "Supplier NPWP Sama", npwp: "0123456789012345"));
        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.True(SqlServerErrors.IsUniqueViolation(ex));
    }

    [Fact]
    public async Task PaymentTermDaysNol_TersimpanNolBukanDefault30()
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
    public async Task CheckConstraint_SafetyStockNegatifDitolakSqlServer()
    {
        await using var db = fixture.CreateDbContext();
        var id = Guid.CreateVersion7();

        var ex = await Assert.ThrowsAsync<SqlException>(() =>
            db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO Items
                    (Id, Code, Name, ItemType, BaseUomCode, SafetyStock, ReorderPoint, StandardCostIdr, LeadTimeDays, IsActive, CreatedAtUtc)
                VALUES
                    ({0}, 'RM-NEGATIF', 'Data Tidak Sah', 'RawMaterial', 'PCS', -1.0, 0.0, 1000.0, 1, 1, SYSUTCDATETIME())
                """,
                id));

        // 547 = The INSERT statement conflicted with the CHECK constraint.
        Assert.Equal(547, ex.Number);
    }

    [Fact]
    public async Task RowVersion_DiperbaruiOtomatisDanMendeteksiKonflikSimultan()
    {
        var now = new DateTimeOffset(2026, 12, 9, 2, 0, 0, TimeSpan.Zero);
        await using (var setupDb = fixture.CreateDbContext())
        {
            setupDb.Items.Add(new Item(
                "RM-CONC-1",
                "Lem Kayu Industri",
                ItemType.RawMaterial,
                "KG",
                10m,
                20m,
                45_000m,
                4,
                now));
            await setupDb.SaveChangesAsync();
        }

        await using var db1 = fixture.CreateDbContext();
        await using var db2 = fixture.CreateDbContext();

        var item1 = await db1.Items.SingleAsync(i => i.Code == "RM-CONC-1");
        var item2 = await db2.Items.SingleAsync(i => i.Code == "RM-CONC-1");
        var versionBefore = item1.RowVersion.ToArray();

        item1.UpdateThresholds(12m, 25m, now.AddMinutes(1));
        await db1.SaveChangesAsync();
        Assert.False(versionBefore.SequenceEqual(item1.RowVersion));

        item2.UpdateThresholds(15m, 30m, now.AddMinutes(2));
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }
}
