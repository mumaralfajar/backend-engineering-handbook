// File: src/Belajar.DataAccessApi/Endpoints/SupplierEndpoints.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Belajar.DataAccessApi.Queries;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Endpoints;

public static class SupplierEndpoints
{
    public static void MapSupplierEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/suppliers/{code}");

        group.MapGet("/", async Task<IResult> (string code, ErpDbContext db, CancellationToken ct) =>
        {
            var supplier = await SupplierQueries.FindAsync(db, RequestParsing.Code(code), ct);
            return supplier is null ? TypedResults.NotFound() : TypedResults.Ok(supplier);
        });

        group.MapPut("/items/{itemCode}", async Task<IResult> (
            string code, string itemCode, ErpDbContext db, CancellationToken ct) =>
        {
            var (supplier, item) = await LoadAsync(db, code, itemCode, ct);
            if (supplier is null || item is null)
            {
                return TypedResults.NotFound();
            }

            supplier.ApproveItem(item);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (SqlServerErrors.IsUniqueViolation(ex))
            {
                // Request lain menambahkan relasi yang sama lebih dulu. Hasil akhirnya sudah sesuai.
            }

            return TypedResults.NoContent();
        });

        group.MapDelete("/items/{itemCode}", async Task<IResult> (
            string code, string itemCode, ErpDbContext db, CancellationToken ct) =>
        {
            var (supplier, item) = await LoadAsync(db, code, itemCode, ct);
            if (supplier is null || item is null || !supplier.RevokeItem(item))
            {
                return TypedResults.NotFound();
            }

            try
            {
                // Yang dihapus hanya baris di tabel join. Supplier dan item tetap ada.
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return TypedResults.NotFound();
            }

            return TypedResults.NoContent();
        });
    }

    private static async Task<(Supplier?, Item?)> LoadAsync(
        ErpDbContext db, string code, string itemCode, CancellationToken ct)
    {
        var supplierCode = RequestParsing.Code(code);
        var normalizedItem = RequestParsing.Code(itemCode);
        var item = await db.Items.SingleOrDefaultAsync(i => i.Code == normalizedItem, ct);
        if (item is null)
        {
            return (null, null);
        }

        // Filtered include: cukup muat relasi yang akan diubah, bukan seluruh daftar item supplier.
        var supplier = await db.Suppliers
            .Include(s => s.ApprovedItems.Where(i => i.Id == item.Id))
            .AsSingleQuery()
            .SingleOrDefaultAsync(s => s.Code == supplierCode, ct);

        return (supplier, item);
    }
}
