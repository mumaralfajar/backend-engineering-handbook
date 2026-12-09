// File: src/Belajar.DataAccessApi/Data/ErpSeedData.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Data;

public static class ErpSeedData
{
    private static readonly DateTimeOffset BaselineUtc =
        new(2026, 12, 1, 0, 0, 0, TimeSpan.Zero);

    // UseSeeding dan UseAsyncSeeding sama-sama perlu disediakan untuk CLI dotnet ef dan runtime app.
    public static void Seed(DbContext context)
    {
        var db = (ErpDbContext)context;

        // `database update <target>` juga memanggil seeding. Lewati bila schema belum di versi terbaru.
        if (db.Database.GetPendingMigrations().Any())
        {
            return;
        }

        var existing = new Existing(
            db.Warehouses.ToDictionary(w => w.Code),
            SuppliersWithApprovedItems(db).ToDictionary(s => s.Code),
            db.Items.Where(i => ItemCodes.Contains(i.Code)).ToDictionary(i => i.Code),
            db.PurchaseOrders.Select(o => o.Number).ToHashSet(),
            db.Boms.Select(b => b.ParentItemId).ToHashSet(),
            db.StockBalances.Select(b => new { b.ItemId, b.WarehouseId }).AsEnumerable()
                .Select(b => (b.ItemId, b.WarehouseId)).ToHashSet(),
            db.StockMovements.Where(m => m.SourceDocument.StartsWith("SEED-"))
                .Select(m => m.SourceDocument).ToHashSet());

        AddMissing(db, existing);
        db.SaveChanges();
    }

    public static async Task SeedAsync(DbContext context, CancellationToken cancellationToken)
    {
        var db = (ErpDbContext)context;
        if ((await db.Database.GetPendingMigrationsAsync(cancellationToken)).Any())
        {
            return;
        }

        var existing = new Existing(
            await db.Warehouses.ToDictionaryAsync(w => w.Code, cancellationToken),
            await SuppliersWithApprovedItems(db).ToDictionaryAsync(s => s.Code, cancellationToken),
            await db.Items.Where(i => ItemCodes.Contains(i.Code)).ToDictionaryAsync(i => i.Code, cancellationToken),
            await db.PurchaseOrders.Select(o => o.Number).ToHashSetAsync(cancellationToken),
            await db.Boms.Select(b => b.ParentItemId).ToHashSetAsync(cancellationToken),
            (await db.StockBalances.Select(b => new { b.ItemId, b.WarehouseId }).ToListAsync(cancellationToken))
                .Select(b => (b.ItemId, b.WarehouseId)).ToHashSet(),
            await db.StockMovements.Where(m => m.SourceDocument.StartsWith("SEED-"))
                .Select(m => m.SourceDocument).ToHashSetAsync(cancellationToken));

        AddMissing(db, existing);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static readonly string[] ItemCodes =
        ["RM-JATI-PAPAN", "RM-SEKRUP-4", "SF-RANGKA-KM01", "FG-KM01-JATI"];

    // Contacts (owned) ikut dimuat otomatis, jadi ini dua koleksi: strateginya harus dipilih.
    private static IQueryable<Supplier> SuppliersWithApprovedItems(ErpDbContext db) =>
        db.Suppliers.Include(s => s.ApprovedItems).AsSplitQuery();

    private sealed record Existing(
        Dictionary<string, Warehouse> Warehouses,
        Dictionary<string, Supplier> Suppliers,
        Dictionary<string, Item> Items,
        HashSet<string> OrderNumbers,
        HashSet<Guid> BomParentIds,
        HashSet<(Guid ItemId, Guid WarehouseId)> Balances,
        HashSet<string> MovementSources);

    private static void AddMissing(ErpDbContext db, Existing existing)
    {
        var jepara = Warehouse("JPR-BB", "Gudang Bahan Baku Jepara", "Jepara", legacy: false);
        var surabaya = Warehouse("SBY-DIST", "Gudang Distribusi Surabaya", "Surabaya", legacy: true);

        var jati = Item("RM-JATI-PAPAN", "Papan Kayu Jati Kering", ItemType.RawMaterial, "M3",
            safety: 2.5000m, reorder: 5.0000m, cost: 14_500_000.0000m, leadTime: 14);
        var sekrup = Item("RM-SEKRUP-4", "Sekrup Kayu 4 cm", ItemType.RawMaterial, "PCS",
            safety: 2_000m, reorder: 3_000m, cost: 250m, leadTime: 5);
        var rangka = Item("SF-RANGKA-KM01", "Rangka Kursi Makan KM-01", ItemType.SemiFinished, "PCS",
            safety: 15.0000m, reorder: 30.0000m, cost: 225_000.0000m, leadTime: 3);
        var kursi = Item("FG-KM01-JATI", "Kursi Makan Jati KM-01", ItemType.FinishedGood, "PCS",
            safety: 10.0000m, reorder: 20.0000m, cost: 485_000.0000m, leadTime: 5);

        var kayu = Supplier("SUP-JATI-01", "CV Kayu Jati Rekaan", "0123456789012345", 30,
            [("Budi Contoh", "budi@kayu-rekaan.test"), ("Sari Contoh", "sari@kayu-rekaan.test")]);
        var finishing = Supplier("SUP-FIN-02", "UD Finishing Nusantara Contoh", null, 14,
            [("Agus Contoh", "agus@finishing-contoh.test")]);

        kayu.ApproveItem(jati);
        kayu.ApproveItem(rangka);
        finishing.ApproveItem(sekrup);

        var shipTo = new ShippingAddress("Jalan Rekaan Industri 1", "Jepara", "59400");

        Order("PO/JRF/2026/11/00001", kayu, jepara, new DateOnly(2026, 11, 5),
            [(jati, 2.5000m, 14_500_000m), (jati, 1.5000m, 14_600_000m), (rangka, 10m, 230_000m)]);
        Order("PO/JRF/2026/11/00002", finishing, null, new DateOnly(2026, 11, 20), [(sekrup, 1_000m, 250m)]);
        Order("PO/JRF/2026/12/00001", kayu, jepara, new DateOnly(2026, 12, 2), [(jati, 3m, 14_550_000m)]);

        Bom(kursi, [(rangka, 1m, 0m), (sekrup, 4m, 0.0200m)]);
        Bom(rangka, [(jati, 0.0250m, 0.1000m), (sekrup, 12m, 0.0200m)]);

        Balance(jati, jepara, 10m, 145_000_000m);
        Balance(sekrup, jepara, 5_000m, 1_250_000m);
        Balance(kursi, surabaya, 25m, 12_125_000m);

        Movement(jati, jepara, StockMovementType.Receipt, 12m, "SEED-GR-001", day: 6);
        Movement(jati, jepara, StockMovementType.Issue, -2m, "SEED-MI-001", day: 12);
        Movement(sekrup, jepara, StockMovementType.Receipt, 5_000m, "SEED-GR-002", day: 21);

        Warehouse Warehouse(string code, string name, string city, bool legacy)
        {
            if (!existing.Warehouses.TryGetValue(code, out var warehouse))
            {
                warehouse = new Warehouse(code, name, city, legacy);
                db.Warehouses.Add(warehouse);
            }

            return warehouse;
        }

        Item Item(string code, string name, ItemType type, string uom,
            decimal safety, decimal reorder, decimal cost, int leadTime)
        {
            if (!existing.Items.TryGetValue(code, out var item))
            {
                item = new Item(code, name, type, uom, safety, reorder, cost, leadTime, BaselineUtc);
                db.Items.Add(item);
            }

            return item;
        }

        Supplier Supplier(string code, string name, string? npwp, int termDays, (string Name, string Email)[] contacts)
        {
            if (!existing.Suppliers.TryGetValue(code, out var supplier))
            {
                supplier = new Supplier(code, name, npwp, termDays);
                db.Suppliers.Add(supplier);
            }

            if (supplier.Contacts.Count == 0)
            {
                foreach (var contact in contacts)
                {
                    supplier.AddContact(contact.Name, contact.Email);
                }
            }

            return supplier;
        }

        void Order(string number, Supplier supplier, Warehouse? warehouse, DateOnly date,
            (Item Item, decimal Quantity, decimal Price)[] lines)
        {
            if (existing.OrderNumbers.Contains(number))
            {
                return;
            }

            var order = new PurchaseOrder(number, supplier, warehouse, date, shipTo, BaselineUtc);
            foreach (var line in lines)
            {
                order.AddLine(line.Item, line.Quantity, line.Price);
            }

            order.Issue();
            db.PurchaseOrders.Add(order);
        }

        void Bom(Item parent, (Item Component, decimal QuantityPer, decimal Scrap)[] lines)
        {
            if (existing.BomParentIds.Contains(parent.Id))
            {
                return;
            }

            var bom = new Bom(parent, version: 1);
            foreach (var line in lines)
            {
                bom.AddComponent(line.Component, line.QuantityPer, line.Scrap);
            }

            db.Boms.Add(bom);
        }

        void Balance(Item item, Warehouse warehouse, decimal quantity, decimal value)
        {
            if (!existing.Balances.Contains((item.Id, warehouse.Id)))
            {
                db.StockBalances.Add(new StockBalance(item, warehouse, quantity, value));
            }
        }

        void Movement(Item item, Warehouse warehouse, StockMovementType type, decimal quantity, string source, int day)
        {
            if (!existing.MovementSources.Contains(source))
            {
                var occurredAtUtc = new DateTimeOffset(2026, 11, day, 2, 0, 0, TimeSpan.Zero);
                db.StockMovements.Add(new StockMovement(item, warehouse, type, quantity, source, occurredAtUtc));
            }
        }
    }
}
