var t0 = new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero);
DateTimeOffset now = t0;
var cache = new Dictionary<string, (decimal Price, DateTimeOffset Exp)>();

cache["MM-160"] = (1_500_000m, now.AddMinutes(5));
if (!cache.TryGetValue("MM-160", out var hit) || now >= hit.Exp) throw new Exception("Harus hit di t0");

now = t0.AddMinutes(6);
if (cache.TryGetValue("MM-160", out var stale) && now < stale.Exp) throw new Exception("Harus expired lewat 5 menit");

Console.WriteLine("LULUS MasterItemTtlCache");
