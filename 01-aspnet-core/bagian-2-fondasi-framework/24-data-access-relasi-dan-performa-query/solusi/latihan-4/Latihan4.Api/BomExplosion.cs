// File: solusi/latihan-4/Latihan4.Api/BomExplosion.cs
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Latihan4.Api;

public sealed record ExplosionRow(string Code, decimal Quantity, int Level, bool IsCycle, bool IsLeaf);

public sealed record MaterialRequirement(string Code, decimal Quantity);

public sealed class BomNotExplodableException(string message) : Exception(message);

public static class BomExplosion
{
    public const int MaxDepth = 20;

    public static async Task<IReadOnlyList<MaterialRequirement>> ExplodeAsync(
        Latihan4DbContext db, int itemId, decimal quantity, CancellationToken cancellationToken)
    {
        List<ExplosionRow> rows;
        try
        {
            // Satu round trip untuk seluruh pohon. Path dipakai untuk mengenali siklus.
            rows = await db.Database.SqlQuery<ExplosionRow>(
                $"""
                WITH Explosion AS (
                    SELECT c.ComponentItemId,
                           CAST({quantity} * c.QuantityPer * (1 + c.ScrapFactor) AS decimal(28,8)) AS Quantity,
                           1 AS Level,
                           CAST(CONCAT('/', c.ParentItemId, '/', c.ComponentItemId, '/') AS varchar(900)) AS Path,
                           CASE WHEN c.ComponentItemId = c.ParentItemId THEN 1 ELSE 0 END AS IsCycle
                    FROM BomComponents AS c
                    WHERE c.ParentItemId = {itemId}
                    UNION ALL
                    SELECT c.ComponentItemId,
                           CAST(e.Quantity * c.QuantityPer * (1 + c.ScrapFactor) AS decimal(28,8)),
                           e.Level + 1,
                           CAST(CONCAT(e.Path, c.ComponentItemId, '/') AS varchar(900)),
                           CASE WHEN CHARINDEX(CONCAT('/', c.ComponentItemId, '/'), e.Path) > 0 THEN 1 ELSE 0 END
                    FROM Explosion AS e
                    JOIN BomComponents AS c ON c.ParentItemId = e.ComponentItemId
                    WHERE e.IsCycle = 0 AND e.Level <= {MaxDepth}
                )
                SELECT i.Code, e.Quantity, e.Level,
                       CAST(e.IsCycle AS bit) AS IsCycle,
                       CAST(CASE WHEN EXISTS (SELECT 1 FROM BomComponents AS c WHERE c.ParentItemId = e.ComponentItemId)
                                 THEN 0 ELSE 1 END AS bit) AS IsLeaf
                FROM Explosion AS e
                JOIN Items AS i ON i.Id = e.ComponentItemId
                """)
                .ToListAsync(cancellationToken);
        }
        catch (SqlException exception) when (exception.Number == 8115)
        {
            throw new BomNotExplodableException("Kebutuhan material melebihi batas angka yang didukung.");
        }

        if (rows.Any(r => r.IsCycle))
        {
            throw new BomNotExplodableException("BOM berputar: ada item yang menjadi komponen dirinya sendiri.");
        }

        if (rows.Any(r => r.Level > MaxDepth))
        {
            throw new BomNotExplodableException($"BOM lebih dalam dari {MaxDepth} tingkat.");
        }

        // Hanya daun (material yang tidak punya BOM) yang dijumlahkan, dibulatkan sekali di akhir.
        return
        [
            .. rows.Where(r => r.IsLeaf)
                .GroupBy(r => r.Code)
                .Select(g => new MaterialRequirement(
                    g.Key, Math.Round(g.Sum(r => r.Quantity), 4, MidpointRounding.AwayFromZero)))
                .OrderBy(m => m.Code, StringComparer.Ordinal),
        ];
    }
}
