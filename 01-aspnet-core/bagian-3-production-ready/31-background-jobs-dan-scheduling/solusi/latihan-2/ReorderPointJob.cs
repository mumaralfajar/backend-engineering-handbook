decimal ReorderPoint(decimal avgDailyUse, int leadDays, decimal safetyStock) =>
    Math.Round(avgDailyUse * leadDays + safetyStock, 4, MidpointRounding.AwayFromZero);

bool ShouldSuggestPr(decimal availablePlusOpenPo, decimal rop, bool managedByMrp) =>
    !managedByMrp && availablePlusOpenPo < rop;

decimal rop = ReorderPoint(0.2m, 14, 1.0m);
if (rop != 3.8m) throw new Exception($"ROP salah: {rop}");
if (!ShouldSuggestPr(2.5m, rop, false)) throw new Exception("Harus menyarankan PR");
if (ShouldSuggestPr(2.5m, rop, true)) throw new Exception("Item MRP tidak boleh dihitung dua kali");

Console.WriteLine("LULUS ReorderPointJob");
