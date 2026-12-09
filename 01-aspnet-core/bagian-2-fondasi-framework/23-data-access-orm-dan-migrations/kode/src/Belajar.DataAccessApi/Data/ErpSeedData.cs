// File: src/Belajar.DataAccessApi/Data/ErpSeedData.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Data;

public static class ErpSeedData
{
    private static readonly DateTimeOffset BaselineUtc =
        new(2026, 12, 1, 0, 0, 0, TimeSpan.Zero);

    private static Warehouse[] CreateWarehouses() =>
    [
        new Warehouse("JPR-BB", "Gudang Bahan Baku Jepara", "Jepara"),
        new Warehouse("SBY-DIST", "Gudang Distribusi Surabaya", "Surabaya", isLegacyManaged: true),
    ];

    private static Supplier[] CreateSuppliers() =>
    [
        new Supplier("SUP-JATI-01", "CV Kayu Jati Rekaan", "0123456789012345", paymentTermDays: 30),
        new Supplier("SUP-FIN-02", "UD Finishing Nusantara Contoh", npwp: null, paymentTermDays: 14),
    ];

    private static Item[] CreateItems() =>
    [
        new Item(
            "RM-JATI-PAPAN",
            "Papan Kayu Jati Kering",
            ItemType.RawMaterial,
            "M3",
            safetyStock: 2.5000m,
            reorderPoint: 5.0000m,
            standardCostIdr: 14_500_000.0000m,
            leadTimeDays: 14,
            createdAtUtc: BaselineUtc),
        new Item(
            "SF-RANGKA-KM01",
            "Rangka Kursi Makan KM-01",
            ItemType.SemiFinished,
            "PCS",
            safetyStock: 15.0000m,
            reorderPoint: 30.0000m,
            standardCostIdr: 225_000.0000m,
            leadTimeDays: 3,
            createdAtUtc: BaselineUtc),
        new Item(
            "FG-KM01-JATI",
            "Kursi Makan Jati KM-01",
            ItemType.FinishedGood,
            "PCS",
            safetyStock: 10.0000m,
            reorderPoint: 20.0000m,
            standardCostIdr: 485_000.0000m,
            leadTimeDays: 5,
            createdAtUtc: BaselineUtc),
    ];

    // UseSeeding dan UseAsyncSeeding sama-sama perlu disediakan untuk CLI dotnet ef dan runtime app.
    public static void Seed(DbContext context)
    {
        var db = (ErpDbContext)context;

        // `database update <target>` juga memanggil seeding. Lewati bila schema belum di versi terbaru.
        if (db.Database.GetPendingMigrations().Any())
        {
            return;
        }

        var changed = false;

        foreach (var warehouse in CreateWarehouses())
        {
            if (!db.Warehouses.Any(w => w.Code == warehouse.Code))
            {
                db.Warehouses.Add(warehouse);
                changed = true;
            }
        }

        foreach (var supplier in CreateSuppliers())
        {
            if (!db.Suppliers.Any(s => s.Code == supplier.Code))
            {
                db.Suppliers.Add(supplier);
                changed = true;
            }
        }

        foreach (var item in CreateItems())
        {
            if (!db.Items.Any(i => i.Code == item.Code))
            {
                db.Items.Add(item);
                changed = true;
            }
        }

        if (changed)
        {
            db.SaveChanges();
        }
    }

    public static async Task SeedAsync(DbContext context, CancellationToken cancellationToken)
    {
        var db = (ErpDbContext)context;
        if ((await db.Database.GetPendingMigrationsAsync(cancellationToken)).Any())
        {
            return;
        }

        var changed = false;

        foreach (var warehouse in CreateWarehouses())
        {
            if (!await db.Warehouses.AnyAsync(w => w.Code == warehouse.Code, cancellationToken))
            {
                db.Warehouses.Add(warehouse);
                changed = true;
            }
        }

        foreach (var supplier in CreateSuppliers())
        {
            if (!await db.Suppliers.AnyAsync(s => s.Code == supplier.Code, cancellationToken))
            {
                db.Suppliers.Add(supplier);
                changed = true;
            }
        }

        foreach (var item in CreateItems())
        {
            if (!await db.Items.AnyAsync(i => i.Code == item.Code, cancellationToken))
            {
                db.Items.Add(item);
                changed = true;
            }
        }

        if (changed)
        {
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
