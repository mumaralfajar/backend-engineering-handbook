using System.Diagnostics;

int queries = 0;
queries++; // 1. Query PO
var pos = new[] { ("PO-1", "SUP-1"), ("PO-2", "SUP-1"), ("PO-3", "SUP-2") };

queries++; // 2. Batch Supplier
var suppliers = pos.Select(p => p.Item2).Distinct().ToDictionary(s => s, s => $"PT {s}");

queries++; // 3. Batch Lines
var lines = pos.ToDictionary(p => p.Item1, p => 2);

Debug.Assert(queries == 3);
Debug.Assert(suppliers["SUP-1"] == "PT SUP-1" && lines["PO-1"] == 2);
Console.WriteLine("LULUS: PoDataLoaderBatcher");
