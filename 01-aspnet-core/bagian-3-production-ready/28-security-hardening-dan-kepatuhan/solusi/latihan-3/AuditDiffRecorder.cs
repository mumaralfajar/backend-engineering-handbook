var entries = new List<(string Actor, string Before, string After)>();

void RecordChange(string actor, decimal before, decimal after) =>
    entries.Add((actor, before.ToString("0"), after.ToString("0")));

RecordChange("finance.jrf", 50_000_000m, 75_000_000m);
if (entries.Count != 1 || entries[0].Before != "50000000" || entries[0].After != "75000000")
    throw new Exception("Audit diff before/after tidak sesuai");

Console.WriteLine("LULUS AuditDiffRecorder");
