// File: src/Belajar.DataAccessApi/Queries/InventoryValueReport.cs
using Belajar.DataAccessApi.Data;
using Dapper;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Belajar.DataAccessApi.Queries;

public sealed record InventoryValueRow(string WarehouseCode, string WarehouseName, int ItemCount, decimal TotalValue);

public static class InventoryValueReport
{
    private const string Select = """
        SELECT w.Code AS WarehouseCode,
               w.Name AS WarehouseName,
               COUNT(b.ItemId) AS ItemCount,
               COALESCE(SUM(b.TotalValue), 0) AS TotalValue
        FROM Warehouses AS w
        LEFT JOIN StockBalances AS b ON b.WarehouseId = w.Id AND b.OnHandQuantity > 0
        """;

    private const string GroupAndOrder = """

        GROUP BY w.Code, w.Name
        ORDER BY w.Code
        """;

    public static async Task<IReadOnlyList<InventoryValueRow>> GetAsync(
        ErpDbContext db, string? warehouseCode, CancellationToken ct)
    {
        // Potongan SQL yang disambung adalah konstanta. Nilai dari pengguna selalu lewat parameter.
        var sql = warehouseCode is null
            ? Select + GroupAndOrder
            : Select + "\nWHERE w.Code = @warehouseCode" + GroupAndOrder;

        var command = new CommandDefinition(
            sql,
            warehouseCode is null ? null : new { warehouseCode },
            // Koneksi dan transaksi milik DbContext dipakai bersama.
            transaction: db.Database.CurrentTransaction?.GetDbTransaction(),
            cancellationToken: ct);

        var rows = await db.Database.GetDbConnection().QueryAsync<InventoryValueRow>(command);
        return rows.AsList();
    }
}
