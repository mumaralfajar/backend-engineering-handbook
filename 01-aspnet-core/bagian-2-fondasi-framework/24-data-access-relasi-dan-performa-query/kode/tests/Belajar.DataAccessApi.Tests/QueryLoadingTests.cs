// File: tests/Belajar.DataAccessApi.Tests/QueryLoadingTests.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class QueryLoadingTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private static readonly DateTimeOffset Now = new(2026, 12, 9, 1, 0, 0, TimeSpan.Zero);

    // Dua PO milik SUP-JATI-01 di data awal: tiga baris dan satu baris.
    private static IQueryable<PurchaseOrder> SeededOrders(ErpDbContext db) =>
        db.PurchaseOrders.Where(o => o.Supplier.Code == "SUP-JATI-01").OrderBy(o => o.Number);

    [Fact]
    public async Task TanpaInclude_KoleksiKosongTanpaError()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var orders = await SeededOrders(db).ToListAsync();

        Assert.All(orders, o => Assert.Empty(o.Lines));
        Assert.All(orders, o => Assert.Null(o.Supplier));
        Assert.Single(sql.Commands);
    }

    [Fact]
    public async Task EntityYangSudahDiTrack_TersambungSendiriWalauTanpaInclude()
    {
        await using var db = fixture.CreateDbContext();
        await db.Suppliers.SingleAsync(s => s.Code == "SUP-JATI-01");

        var orders = await SeededOrders(db).ToListAsync();

        // Relationship fix-up: hasilnya bergantung pada apa yang kebetulan sudah dimuat.
        Assert.All(orders, o => Assert.Equal("SUP-JATI-01", o.Supplier.Code));
    }

    [Fact]
    public async Task ExplicitLoadingDiDalamLoop_AdalahNPlusSatu()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var orders = await SeededOrders(db).ToListAsync();
        foreach (var order in orders)
        {
            await db.Entry(order).Collection(o => o.Lines).LoadAsync();
        }

        Assert.Equal(2, orders.Count);
        Assert.Equal(4, orders.Sum(o => o.Lines.Count));
        // 1 query daftar + 1 query per PO.
        Assert.Equal(3, sql.Commands.Count);
    }

    [Fact]
    public async Task Include_MemuatSemuanyaDalamSatuCommand()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var orders = await SeededOrders(db).Include(o => o.Lines).ThenInclude(l => l.Item).ToListAsync();

        Assert.Equal(4, orders.Sum(o => o.Lines.Count));
        Assert.Single(sql.Commands);
        // Entity utuh: semua kolom item ikut, termasuk yang tidak akan dipakai.
        Assert.Contains("[RowVersion]", sql.Commands[0].Text);
    }

    [Fact]
    public async Task Projection_SatuCommandHanyaKolomYangDimintaDanTanpaTracking()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var rows = await SeededOrders(db)
            .Select(o => new
            {
                o.Number,
                SupplierName = o.Supplier.Name,
                Lines = o.Lines.OrderBy(l => l.LineNumber).Select(l => new { l.Item.Code, l.Amount }).ToList(),
            })
            .ToListAsync();

        Assert.Equal(4, rows.Sum(r => r.Lines.Count));
        Assert.Single(sql.Commands);
        Assert.DoesNotContain("[RowVersion]", sql.Commands[0].Text);
        Assert.DoesNotContain("[Npwp]", sql.Commands[0].Text);
        Assert.Empty(db.ChangeTracker.Entries());
    }

    [Fact]
    public async Task ExplicitQuery_MenghitungDiDatabaseTanpaMemuatKoleksi()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);
        var order = await db.PurchaseOrders.SingleAsync(o => o.Number == "PO/JRF/2026/11/00001");
        sql.Clear();

        var count = await db.Entry(order).Collection(o => o.Lines).Query().CountAsync(l => l.OrderedQuantity > 2);

        Assert.Equal(2, count);
        Assert.Contains("COUNT(*)", Assert.Single(sql.Commands).Text);
        Assert.False(db.Entry(order).Collection(o => o.Lines).IsLoaded);
        Assert.Empty(order.Lines);
    }

    [Fact]
    public async Task AsNoTracking_MembuatSalinanItemPerBaris()
    {
        await using var db = fixture.CreateDbContext();
        var query = db.PurchaseOrders
            .Where(o => o.Number == "PO/JRF/2026/11/00001")
            .Include(o => o.Lines).ThenInclude(l => l.Item);

        var plain = await query.AsNoTracking().SingleAsync();
        var resolved = await query.AsNoTrackingWithIdentityResolution().SingleAsync();

        // Baris 1 dan 2 sama-sama merujuk papan jati.
        var plainItems = plain.Lines.OrderBy(l => l.LineNumber).Select(l => l.Item).ToList();
        var resolvedItems = resolved.Lines.OrderBy(l => l.LineNumber).Select(l => l.Item).ToList();
        Assert.Equal(plainItems[0].Id, plainItems[1].Id);
        Assert.NotSame(plainItems[0], plainItems[1]);
        Assert.Same(resolvedItems[0], resolvedItems[1]);
        Assert.Empty(db.ChangeTracker.Entries());
    }

    [Fact]
    public async Task DuaKoleksiSejajar_SingleQueryMengalikanBarisSplitQueryTidak()
    {
        await using (var setup = fixture.CreateDbContext())
        {
            var supplier = new Supplier("SUP-KALI-01", "Supplier uji perkalian baris", null);
            var items = await setup.Items.OrderBy(i => i.Code).ToListAsync();
            for (var i = 1; i <= 3; i++)
            {
                supplier.AddContact($"Kontak {i}", $"kontak{i}@kali.test");
            }

            items.ForEach(supplier.ApproveItem);
            for (var i = 1; i <= 5; i++)
            {
                var order = new PurchaseOrder(
                    $"PO/KALI/{i}", supplier, null, new DateOnly(2026, 12, i),
                    new ShippingAddress("Jalan Uji 1", "Jepara", "59400"), Now);
                order.AddLine(items[0], 1, 1000);
                setup.PurchaseOrders.Add(order);
            }

            await setup.SaveChangesAsync();
        }

        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);
        var query = db.Suppliers
            .AsNoTracking()
            .Where(s => s.Code == "SUP-KALI-01")
            .Include(s => s.ApprovedItems)
            .Include(s => s.PurchaseOrders);

        var single = await query.AsSingleQuery().SingleAsync();
        Assert.Single(sql.Commands);
        // 3 kontak x 4 item x 5 PO.
        Assert.Equal(60, await sql.CountRowsAsync(fixture.ConnectionString));

        sql.Clear();
        var split = await query.AsSplitQuery().SingleAsync();
        Assert.Equal(4, sql.Commands.Count);
        // 1 supplier + 3 kontak + 4 item + 5 PO.
        Assert.Equal(13, await sql.CountRowsAsync(fixture.ConnectionString));

        foreach (var result in new[] { single, split })
        {
            Assert.Equal(3, result.Contacts.Count);
            Assert.Equal(4, result.ApprovedItems.Count);
            Assert.Equal(5, result.PurchaseOrders.Count);
        }
    }

    [Fact]
    public async Task DuaKoleksiTanpaMemilihStrategi_DitolakKonfigurasiAplikasi()
    {
        await using var db = fixture.CreateDbContext();

        // Contacts (owned) sudah satu koleksi, jadi satu Include saja sudah cukup.
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            db.Suppliers.Include(s => s.ApprovedItems).ToListAsync());

        Assert.Contains("MultipleCollectionIncludeWarning", error.Message);
    }

    [Fact]
    public async Task SplitQuery_PenulisLainDiAntaraDuaCommandMenghasilkanDataTidakKonsisten()
    {
        var orderId = await CreateOrderAsync("PO/SPLIT/1");
        var writer = new BeforeSecondQuery(async () =>
        {
            await using var other = fixture.CreateDbContext();
            await other.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO PurchaseOrderLines
                    (Id, PurchaseOrderId, LineNumber, ItemId, OrderedQuantity, UomCode, UnitPrice, Amount)
                SELECT NEWID(), PurchaseOrderId, 2, ItemId, 1, UomCode, 5000, 5000
                FROM PurchaseOrderLines WHERE PurchaseOrderId = {orderId};
                UPDATE PurchaseOrders SET TotalAmount = TotalAmount + 5000 WHERE Id = {orderId};
                """);
        });
        await using var db = fixture.CreateDbContext(writer);

        var order = await db.PurchaseOrders
            .AsNoTracking()
            .Include(o => o.Lines)
            .AsSplitQuery()
            .SingleAsync(o => o.Id == orderId);

        // Header dibaca sebelum perubahan, barisnya sesudah perubahan.
        Assert.Equal(1000m, order.TotalAmount);
        Assert.Equal(6000m, order.Lines.Sum(l => l.Amount));
    }

    [Fact]
    public async Task SplitQueryDenganTake_EfCore10MenambahkanKunciPadaUrutanSetiapCommand()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        await db.PurchaseOrders.OrderBy(o => o.OrderDate).Take(2).Include(o => o.Lines).AsSplitQuery().ToListAsync();

        Assert.Equal(2, sql.Commands.Count);
        Assert.All(sql.Commands, c => Assert.Contains("ORDER BY [p].[OrderDate], [p].[Id]", c.Text));
    }

    [Fact]
    public async Task SkipTakeTanpaKoleksi_TidakMendapatKunciTambahan()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        await db.PurchaseOrders.OrderBy(o => o.OrderDate).Skip(1).Take(1).Select(o => o.Number).ToListAsync();

        var text = Assert.Single(sql.Commands).Text;
        Assert.Contains("ORDER BY [p].[OrderDate]", text);
        Assert.DoesNotContain("[p].[Id]", text);
    }

    [Fact]
    public async Task ToStringDiProjection_MenjadiCastNvarcharMax()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        await db.PurchaseOrders.Select(o => o.Status.ToString()).ToListAsync();
        await db.PurchaseOrders.Select(o => o.Status).ToListAsync();

        Assert.Contains("CAST([p].[Status] AS nvarchar(max))", sql.Commands[0].Text);
        Assert.DoesNotContain("CAST", sql.Commands[1].Text);
    }

    private async Task<Guid> CreateOrderAsync(string number)
    {
        await using var db = fixture.CreateDbContext();
        var supplier = await db.Suppliers.SingleAsync(s => s.Code == "SUP-FIN-02");
        var item = await db.Items.SingleAsync(i => i.Code == "RM-SEKRUP-4");
        var order = new PurchaseOrder(
            number, supplier, null, new DateOnly(2026, 12, 9),
            new ShippingAddress("Jalan Uji 1", "Jepara", "59400"), Now);
        order.AddLine(item, 4, 250);
        db.PurchaseOrders.Add(order);
        await db.SaveChangesAsync();
        return order.Id;
    }

    // Menjalankan perubahan dari "proses lain" tepat sebelum command kedua split query.
    private sealed class BeforeSecondQuery(Func<Task> action) : DbCommandInterceptor
    {
        private int _count;

        public override async ValueTask<InterceptionResult<System.Data.Common.DbDataReader>> ReaderExecutingAsync(
            System.Data.Common.DbCommand command,
            CommandEventData eventData,
            InterceptionResult<System.Data.Common.DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            if (Interlocked.Increment(ref _count) == 2)
            {
                await action();
            }

            return result;
        }
    }
}
