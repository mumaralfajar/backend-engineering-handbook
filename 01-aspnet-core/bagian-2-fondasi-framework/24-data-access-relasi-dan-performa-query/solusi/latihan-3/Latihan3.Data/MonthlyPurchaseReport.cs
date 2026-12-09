// File: solusi/latihan-3/Latihan3.Data/MonthlyPurchaseReport.cs
using System.Data;
using Dapper;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Latihan3.Data;

public sealed record SupplierPurchase(string SupplierCode, int OrderCount, decimal TotalAmount);

public static class MonthlyPurchaseReport
{
    public const string Sql = """
        SELECT SupplierCode, COUNT(*) AS OrderCount, SUM(TotalAmount) AS TotalAmount
        FROM PurchaseOrders
        WHERE OrderDate >= @From AND OrderDate < @ToExclusive AND Status <> N'Cancelled'
        GROUP BY SupplierCode
        ORDER BY SupplierCode;
        """;

    public static async Task<IReadOnlyList<SupplierPurchase>> GetAsync(
        Latihan3DbContext db, int year, int month, CancellationToken cancellationToken)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(year, 2000);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(year, 2100);
        ArgumentOutOfRangeException.ThrowIfLessThan(month, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(month, 12);

        // Rentang setengah terbuka dan tipe DbType.Date: kolom date tidak kena konversi implisit.
        var from = new DateTime(year, month, 1);
        var parameters = new DynamicParameters();
        parameters.Add("From", from, DbType.Date);
        parameters.Add("ToExclusive", from.AddMonths(1), DbType.Date);

        var rows = await db.Database.GetDbConnection().QueryAsync<SupplierPurchase>(new CommandDefinition(
            Sql,
            parameters,
            transaction: db.Database.CurrentTransaction?.GetDbTransaction(),
            cancellationToken: cancellationToken));
        return rows.AsList();
    }
}
