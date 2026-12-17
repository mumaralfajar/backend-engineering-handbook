using System;
using System.Collections.Generic;
using System.Linq;

var history = new List<(decimal Price, DateTimeOffset From, DateTimeOffset? To)>
{
    (100_000m, DateTimeOffset.Parse("2026-12-01T00:00:00Z"), DateTimeOffset.Parse("2026-12-10T00:00:00Z")),
    (125_000m, DateTimeOffset.Parse("2026-12-10T00:00:00Z"), null),
};

var target = DateTimeOffset.Parse("2026-12-05T00:00:00Z");
var price = history.Single(h => h.From <= target && (h.To is null || h.To > target)).Price;
if (price != 100_000m) throw new Exception("Temporal price salah");

Console.WriteLine("LULUS TemporalPriceHistoryQuery");
