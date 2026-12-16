var saved = new List<string>();

(bool Saved, int Errors) Import(IReadOnlyList<(int Row, string Code, decimal Price)> rows)
{
    var errs = rows.Where(r => r.Price < 0m).ToList();
    if (errs.Count > 0) return (false, errs.Count);
    saved.AddRange(rows.Select(r => r.Code));
    return (true, 0);
}

var bad = Enumerable.Range(1, 1000).Select(i => (i, $"ITM-{i}", i == 512 ? -1m : 1000m)).ToList();
var resBad = Import(bad);
if (resBad.Saved || saved.Count != 0) throw new Exception("Import gagal tidak boleh menyimpan sebagian");

var good = Enumerable.Range(1, 1000).Select(i => (i, $"ITM-{i}", 1000m)).ToList();
var resGood = Import(good);
if (!resGood.Saved || saved.Count != 1000) throw new Exception("Import valid harus menyimpan 1.000 baris");

Console.WriteLine("LULUS AtomicBulkItemImporter");
