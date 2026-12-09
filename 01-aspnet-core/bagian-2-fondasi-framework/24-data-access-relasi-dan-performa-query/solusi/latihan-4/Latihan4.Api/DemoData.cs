// File: solusi/latihan-4/Latihan4.Api/DemoData.cs
using Microsoft.EntityFrameworkCore;

namespace Latihan4.Api;

// Hanya dipanggil di environment Development agar pembaca punya data untuk dicoba.
public static class DemoData
{
    public static async Task EnsureAsync(Latihan4DbContext db)
    {
        await db.Database.EnsureCreatedAsync();
        if (await db.Items.AnyAsync())
        {
            return;
        }

        var codes = new[] { "KURSI", "RANGKA", "KAYU", "SEKRUP" };
        db.Items.AddRange(codes.Select(c => new Item { Code = c }));
        await db.SaveChangesAsync();

        var ids = await db.Items.ToDictionaryAsync(i => i.Code, i => i.Id);
        db.BomComponents.AddRange(
            new BomComponent { ParentItemId = ids["KURSI"], ComponentItemId = ids["RANGKA"], QuantityPer = 1, ScrapFactor = 0 },
            new BomComponent { ParentItemId = ids["KURSI"], ComponentItemId = ids["SEKRUP"], QuantityPer = 8, ScrapFactor = 0 },
            new BomComponent { ParentItemId = ids["RANGKA"], ComponentItemId = ids["KAYU"], QuantityPer = 0.5m, ScrapFactor = 0.1m },
            new BomComponent { ParentItemId = ids["RANGKA"], ComponentItemId = ids["SEKRUP"], QuantityPer = 12, ScrapFactor = 0 });
        await db.SaveChangesAsync();
    }
}
