// File: tests/Belajar.DataAccessApi.Tests/RelationshipTests.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class RelationshipTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private static readonly DateTimeOffset Now = new(2026, 12, 9, 1, 0, 0, TimeSpan.Zero);
    private static readonly ShippingAddress Address = new("Jalan Uji 1", "Jepara", "59400");

    private sealed record ForeignKeyAction(string Name, string OnDelete);

    [Fact]
    public async Task ForeignKeyDiDatabase_SesuaiKonfigurasiDeleteBehavior()
    {
        await using var db = fixture.CreateDbContext();

        var actions = await db.Database
            .SqlQuery<ForeignKeyAction>(
                $"SELECT name AS Name, delete_referential_action_desc AS OnDelete FROM sys.foreign_keys")
            .ToDictionaryAsync(f => f.Name, f => f.OnDelete);

        Assert.Equal("NO_ACTION", actions["FK_PurchaseOrders_Suppliers_SupplierId"]);
        Assert.Equal("NO_ACTION", actions["FK_PurchaseOrders_Warehouses_DestinationWarehouseId"]);
        Assert.Equal("CASCADE", actions["FK_PurchaseOrderLines_PurchaseOrders_PurchaseOrderId"]);
        Assert.Equal("NO_ACTION", actions["FK_PurchaseOrderLines_Items_ItemId"]);
        Assert.Equal("CASCADE", actions["FK_BomLines_Boms_BomId"]);
        Assert.Equal("CASCADE", actions["FK_SupplierContacts_Suppliers_SupplierId"]);
        Assert.Equal("CASCADE", actions["FK_SupplierItems_Items_ApprovedItemsId"]);
        Assert.Equal("CASCADE", actions["FK_SupplierItems_Suppliers_ApprovedSuppliersId"]);
    }

    [Fact]
    public async Task HapusHeaderPo_BarisIkutTerhapusOlehDatabase()
    {
        var order = await CreateOrderAsync("PO/REL/CASCADE", warehouse: null);

        await using (var db = fixture.CreateDbContext())
        {
            db.PurchaseOrders.Remove(await db.PurchaseOrders.SingleAsync(o => o.Id == order));
            await db.SaveChangesAsync();
        }

        await using var verify = fixture.CreateDbContext();
        var orphans = await verify.Database
            .SqlQuery<int>($"SELECT COUNT(*) AS [Value] FROM PurchaseOrderLines WHERE PurchaseOrderId = {order}")
            .SingleAsync();
        Assert.Equal(0, orphans);
    }

    [Fact]
    public async Task HapusSupplierYangPunyaPo_DitolakForeignKey()
    {
        await using var db = fixture.CreateDbContext();
        db.Suppliers.Remove(await db.Suppliers.SingleAsync(s => s.Code == "SUP-JATI-01"));

        var error = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());

        Assert.Equal(547, Assert.IsType<SqlException>(error.InnerException).Number);
    }

    [Fact]
    public async Task RelasiOpsional_FkDiNullkanEfHanyaBilaDependentDimuat()
    {
        await CreateWarehouseAsync("GDG-OPS-1");
        var order = await CreateOrderAsync("PO/REL/OPSIONAL", "GDG-OPS-1");

        // Dependent tidak dimuat: database yang menolak.
        await using (var db = fixture.CreateDbContext())
        {
            db.Warehouses.Remove(await db.Warehouses.SingleAsync(w => w.Code == "GDG-OPS-1"));
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }

        // Dependent ikut di-track: ClientSetNull membuat EF Core mengosongkan FK lebih dulu.
        await using (var db = fixture.CreateDbContext())
        {
            var warehouse = await db.Warehouses.SingleAsync(w => w.Code == "GDG-OPS-1");
            await db.PurchaseOrders.Where(o => o.Id == order).LoadAsync();
            db.Warehouses.Remove(warehouse);
            await db.SaveChangesAsync();
        }

        await using var verify = fixture.CreateDbContext();
        Assert.Null((await verify.PurchaseOrders.SingleAsync(o => o.Id == order)).DestinationWarehouseId);
    }

    [Fact]
    public async Task ManyToMany_MenyetujuiDuaKaliTetapSatuBarisDanHapusItemMembersihkanJoin()
    {
        await using (var db = fixture.CreateDbContext())
        {
            var item = new Item("RM-JOIN-1", "Lem uji join", ItemType.RawMaterial, "LTR", 0, 0, 1000, 1, Now);
            var supplier = new Supplier("SUP-JOIN-1", "Supplier uji join", null);
            supplier.ApproveItem(item);
            supplier.ApproveItem(item);
            db.Suppliers.Add(supplier);
            await db.SaveChangesAsync();
        }

        await using (var db = fixture.CreateDbContext())
        {
            Assert.Equal(1, await CountJoinRowsAsync(db));
            db.Items.Remove(await db.Items.SingleAsync(i => i.Code == "RM-JOIN-1"));
            await db.SaveChangesAsync();
        }

        await using var verify = fixture.CreateDbContext();
        Assert.Equal(0, await CountJoinRowsAsync(verify));
        Assert.True(await verify.Suppliers.AnyAsync(s => s.Code == "SUP-JOIN-1"));
    }

    [Fact]
    public async Task OwnedType_SelaluIkutDimuatTanpaInclude()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var supplier = await db.Suppliers.SingleAsync(s => s.Code == "SUP-JATI-01");

        Assert.Equal(2, supplier.Contacts.Count);
        Assert.Contains("[SupplierContacts]", Assert.Single(sql.Commands).Text);
    }

    [Fact]
    public async Task ComplexType_MenjadiKolomDiTabelPoDanBisaDibandingkanPerNilai()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);
        var wanted = new ShippingAddress("Jalan Rekaan Industri 1", "Jepara", "59400");

        var count = await db.PurchaseOrders.CountAsync(o => o.ShipTo == wanted);

        Assert.Equal(3, count);
        var text = Assert.Single(sql.Commands).Text;
        Assert.Contains("[ShipTo_Street]", text);
        Assert.Contains("[ShipTo_City]", text);
        Assert.Contains("[ShipTo_PostalCode]", text);
        Assert.DoesNotContain("JOIN", text);
    }

    private static Task<int> CountJoinRowsAsync(ErpDbContext db) =>
        db.Database
            .SqlQuery<int>(
                $"""
                SELECT COUNT(*) AS [Value] FROM SupplierItems AS si
                JOIN Suppliers AS s ON s.Id = si.ApprovedSuppliersId
                WHERE s.Code = 'SUP-JOIN-1'
                """)
            .SingleAsync();

    private async Task CreateWarehouseAsync(string code)
    {
        await using var db = fixture.CreateDbContext();
        db.Warehouses.Add(new Warehouse(code, "Gudang uji relasi", "Jepara"));
        await db.SaveChangesAsync();
    }

    private async Task<Guid> CreateOrderAsync(string number, string? warehouse)
    {
        await using var db = fixture.CreateDbContext();
        var supplier = await db.Suppliers.SingleAsync(s => s.Code == "SUP-FIN-02");
        var destination = warehouse is null ? null : await db.Warehouses.SingleAsync(w => w.Code == warehouse);
        var order = new PurchaseOrder(number, supplier, destination, new DateOnly(2026, 12, 9), Address, Now);
        order.AddLine(await db.Items.SingleAsync(i => i.Code == "RM-SEKRUP-4"), 10, 250);
        db.PurchaseOrders.Add(order);
        await db.SaveChangesAsync();
        return order.Id;
    }
}
