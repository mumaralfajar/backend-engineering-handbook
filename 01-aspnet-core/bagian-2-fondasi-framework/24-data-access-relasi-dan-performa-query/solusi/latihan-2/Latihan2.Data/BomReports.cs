// File: solusi/latihan-2/Latihan2.Data/BomReports.cs
using Microsoft.EntityFrameworkCore;

namespace Latihan2.Data;

public sealed record BomSummary(string ParentCode, int ComponentCount, string ComponentCodes);

public static class BomReports
{
    // Versi awal yang harus diperbaiki: jumlah query tumbuh mengikuti jumlah BOM.
    public static async Task<List<BomSummary>> NaiveAsync(Latihan2DbContext db, CancellationToken cancellationToken)
    {
        var result = new List<BomSummary>();
        foreach (var bom in await db.Boms.OrderBy(b => b.Id).ToListAsync(cancellationToken))
        {
            await db.Entry(bom).Reference(b => b.ParentItem).LoadAsync(cancellationToken);
            await db.Entry(bom).Collection(b => b.Lines).Query()
                .Include(l => l.ComponentItem)
                .LoadAsync(cancellationToken);

            var codes = bom.Lines.Select(l => l.ComponentItem.Code).Order(StringComparer.Ordinal);
            result.Add(new BomSummary(bom.ParentItem.Code, bom.Lines.Count, string.Join(",", codes)));
        }

        return result;
    }

    public static async Task<List<BomSummary>> ProjectedAsync(Latihan2DbContext db, CancellationToken cancellationToken)
    {
        var rows = await db.Boms
            .OrderBy(b => b.Id)
            .Select(b => new
            {
                ParentCode = b.ParentItem.Code,
                Codes = b.Lines.OrderBy(l => l.ComponentItem.Code).Select(l => l.ComponentItem.Code).ToList(),
            })
            .ToListAsync(cancellationToken);

        // Penggabungan string dilakukan di memori, atas data yang sudah sekecil mungkin.
        return rows.ConvertAll(r => new BomSummary(r.ParentCode, r.Codes.Count, string.Join(",", r.Codes)));
    }
}
