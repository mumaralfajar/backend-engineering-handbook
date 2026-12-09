// File: src/Belajar.DataAccessApi/Endpoints/InventoryEndpoints.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Queries;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Endpoints;

public static class InventoryEndpoints
{
    public static void MapInventoryEndpoints(this WebApplication app)
    {
        app.MapGet("/api/v1/warehouses/{warehouseCode}/items/{itemCode}/stock-card", async Task<IResult> (
            string warehouseCode,
            string itemCode,
            ErpDbContext db,
            TimeProvider clock,
            CancellationToken ct,
            string? from,
            string? to,
            string? limit) =>
        {
            var errors = new Dictionary<string, string[]>();
            var toDate = RequestParsing.Date(errors, "to", to) ?? StockCardQueries.Today(clock);
            var fromDate = RequestParsing.Date(errors, "from", from) ?? toDate.AddDays(-29);
            var take = RequestParsing.Integer(errors, "limit", limit, fallback: 100, max: 500);
            if (errors.Count == 0 && (fromDate > toDate || toDate.DayNumber - fromDate.DayNumber > 366))
            {
                errors["from"] = ["Tanggal awal harus sebelum tanggal akhir, dengan rentang maksimal 366 hari."];
            }

            if (errors.Count > 0)
            {
                return TypedResults.ValidationProblem(errors);
            }

            var warehouse = RequestParsing.Code(warehouseCode);
            var item = RequestParsing.Code(itemCode);
            var warehouseId = await db.Warehouses
                .Where(w => w.Code == warehouse).Select(w => (Guid?)w.Id).SingleOrDefaultAsync(ct);
            var itemId = await db.Items
                .Where(i => i.Code == item).Select(i => (Guid?)i.Id).SingleOrDefaultAsync(ct);
            if (warehouseId is null || itemId is null)
            {
                return TypedResults.NotFound();
            }

            var (fromUtc, toUtc) = StockCardQueries.ToUtcRange(fromDate, toDate);
            var entries = await StockCardQueries
                .Entries(db, itemId.Value, warehouseId.Value, fromUtc, toUtc, take)
                .ToListAsync(ct);
            return TypedResults.Ok(entries);
        });

        app.MapGet("/api/v1/reports/inventory-value", async Task<IResult> (
            ErpDbContext db, CancellationToken ct, string? warehouseCode) =>
        {
            var code = warehouseCode is null ? null : RequestParsing.Code(warehouseCode);
            if (code is { Length: 0 or > 24 })
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["warehouseCode"] = ["Isi 1 sampai 24 karakter."],
                });
            }

            var rows = await InventoryValueReport.GetAsync(db, code, ct);
            return code is not null && rows.Count == 0 ? TypedResults.NotFound() : TypedResults.Ok(rows);
        });
    }
}
