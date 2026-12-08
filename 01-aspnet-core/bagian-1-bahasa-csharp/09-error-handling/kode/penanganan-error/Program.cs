// File: penanganan-error/Program.cs
using Belajar.ErrorHandling.PenangananError;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Error Handling C# ===");

// 1. Pembuktian throw; menjaga stack frame asal vs throw ex; memotong stack frame
bool throwBenarJagaFrame = false;
try
{
    LayananErrorGudang.UjiRethrowBenar();
}
catch (InvalidOperationException ex)
{
    throwBenarJagaFrame = ex.StackTrace?.Contains(nameof(LayananErrorGudang)) == true
        && ex.StackTrace.Contains("LangkahDalamValidasi");
}

bool throwRusakHilangFrame = false;
try
{
    LayananErrorGudang.UjiRethrowRusak();
}
catch (InvalidOperationException ex)
{
    throwRusakHilangFrame = !(ex.StackTrace?.Contains("LangkahDalamValidasi") ?? false);
}
Console.WriteLine($"StackTrace: throw; jagaFrame={throwBenarJagaFrame} | throw ex; hilangFrame={throwRusakHilangFrame}");

// 2. Exception filter 'when' + custom exception + InnerException
string hasilFilter = string.Empty;
try
{
    LayananErrorGudang.SinkronisasiEksternal("JATI-KRS-01", 2, 10);
}
catch (StokGudangException ex) when (ex.KodeError == "STOK_HABIS")
{
    hasilFilter = $"Tertangkap filter when: kode={ex.KodeError}, sku={ex.Sku}, inner={ex.InnerException?.GetType().Name}";
}
Console.WriteLine(hasilFilter);

// 3. Deterministic IDisposable (using) & IAsyncDisposable (await using)
List<string> audit = [];
try
{
    using SesiKunciGudang sesi = new("SMG-01", audit);
    sesi.CatatAktivitas("AMBIL_STOK");
    throw new InvalidOperationException("Simulasi error tengah transaksi");
}
catch (InvalidOperationException)
{
    audit.Add("CAUGHT_SYNC");
}
Console.WriteLine($"IDisposable walau exception: {string.Join(" -> ", audit)}");

List<string> auditAsync = [];
await using (KoneksiAuditAsync conn = new("PG-AUDIT", auditAsync))
{
    await conn.CatatAsync("CEK_OPNAME");
}
Console.WriteLine($"IAsyncDisposable urut: {string.Join(" -> ", auditAsync)}");

// 4. Result<T> pattern vs exception untuk validasi domain rutin
Dictionary<string, (int Stok, decimal Harga)> katalog = new(StringComparer.OrdinalIgnoreCase)
{
    ["JATI-MJA-02"] = (Stok: 5, Harga: 2_400_000m)
};
HasilOperasi<decimal> ok = LayananErrorGudang.HitungNilaiAmbil(katalog, "JATI-MJA-02", 2);
HasilOperasi<decimal> gagal = LayananErrorGudang.HitungNilaiAmbil(katalog, "JATI-MJA-02", 99);
Console.WriteLine(string.Format(
    LayananErrorGudang.IdCulture,
    "Result OK={0} (Rp {1:N0}) | Result Gagal={2} ({3})",
    ok.Berhasil,
    ok.Nilai,
    gagal.Berhasil,
    gagal.KodeError));
