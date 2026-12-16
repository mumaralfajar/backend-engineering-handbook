using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Belajar.TransaksiApi;

public sealed record ReserveStockRequest(string ItemId, int Amount, int ExpectedVersion);
public sealed record TransferStockRequest(string FromItemId, string ToItemId, int Amount);
public sealed record MutationResult(bool Success, int StatusCode, string Message, int? NewQuantity = null, int? NewVersion = null);

public sealed class StockMutationService(InventoryDbContext db)
{
    public async Task<MutationResult> ReserveAsync(string idempotencyKey, ReserveStockRequest req)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
            return new MutationResult(false, 400, "Header Idempotency-Key wajib diisi.");
        if (req.Amount <= 0)
            return new MutationResult(false, 400, "Jumlah reservasi harus lebih dari nol.");

        var hash = ComputeHash($"{req.ItemId}:{req.Amount}:{req.ExpectedVersion}");
        var existing = await db.IdempotencyRecords.AsNoTracking().FirstOrDefaultAsync(x => x.Key == idempotencyKey);
        if (existing is not null)
        {
            if (existing.RequestHash != hash)
                return new MutationResult(false, 409, "Idempotency-Key sudah dipakai dengan payload berbeda.");
            return JsonSerializer.Deserialize<MutationResult>(existing.ResponseJson)!;
        }

        await using var tx = await db.Database.BeginTransactionAsync();
        var item = await db.StockItems.FirstOrDefaultAsync(x => x.Id == req.ItemId);
        if (item is null)
            return new MutationResult(false, 404, "Item stok tidak ditemukan.");
        if (item.Version != req.ExpectedVersion)
            return new MutationResult(false, 409, "Konflik concurrency: versi stok telah berubah.");
        if (item.Quantity < req.Amount)
            return new MutationResult(false, 422, "Stok tidak mencukupi.");

        item.Quantity -= req.Amount;
        item.Version += 1;

        var result = new MutationResult(true, 200, "Reservasi stok berhasil.", item.Quantity, item.Version);
        db.IdempotencyRecords.Add(new IdempotencyRecord
        {
            Key = idempotencyKey,
            RequestHash = hash,
            ResponseJson = JsonSerializer.Serialize(result),
        });

        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return result;
        }
        catch (DbUpdateConcurrencyException)
        {
            await tx.RollbackAsync();
            return new MutationResult(false, 409, "Konflik concurrency saat menyimpan.");
        }
    }

    public async Task<MutationResult> TransferAsync(TransferStockRequest req)
    {
        if (req.Amount <= 0 || req.FromItemId == req.ToItemId)
            return new MutationResult(false, 400, "Parameter transfer stok tidak valid.");

        var orderedIds = string.CompareOrdinal(req.FromItemId, req.ToItemId) <= 0
            ? new[] { req.FromItemId, req.ToItemId }
            : new[] { req.ToItemId, req.FromItemId };

        await using var tx = await db.Database.BeginTransactionAsync();
        var first = await db.StockItems.FirstOrDefaultAsync(x => x.Id == orderedIds[0]);
        var second = await db.StockItems.FirstOrDefaultAsync(x => x.Id == orderedIds[1]);
        var source = req.FromItemId == orderedIds[0] ? first : second;
        var target = req.ToItemId == orderedIds[0] ? first : second;

        if (source is null || target is null)
            return new MutationResult(false, 404, "Gudang asal atau tujuan tidak ditemukan.");
        if (source.Quantity < req.Amount)
        {
            await tx.RollbackAsync();
            return new MutationResult(false, 422, "Stok gudang asal tidak cukup; transaksi di-rollback.");
        }

        source.Quantity -= req.Amount;
        source.Version += 1;
        target.Quantity += req.Amount;
        target.Version += 1;

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return new MutationResult(true, 200, "Transfer antargudang berhasil.", source.Quantity, source.Version);
    }

    private static string ComputeHash(string raw) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
}
