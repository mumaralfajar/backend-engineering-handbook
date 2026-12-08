// File: penanganan-error/ModelErrorGudang.cs
using System.Globalization;

namespace Belajar.ErrorHandling.PenangananError;

// 1. Custom domain exception menyimpan metadata terstruktur + inner exception chaining
public sealed class StokGudangException : Exception
{
    public string KodeError { get; }
    public string Sku { get; }

    public StokGudangException(string kodeError, string sku, string pesan, Exception? inner = null)
        : base(pesan, inner)
    {
        KodeError = kodeError;
        Sku = sku;
    }
}

// 2. Result pattern untuk penolakan bisnis terduga tanpa biaya stack trace
public readonly record struct HasilOperasi<T>(bool Berhasil, T? Nilai, string? KodeError, string? Pesan)
{
    public static HasilOperasi<T> Ok(T nilai) => new(true, nilai, null, null);
    public static HasilOperasi<T> Gagal(string kodeError, string pesan) => new(false, default, kodeError, pesan);
}

// 3. Deterministic cleanup via IDisposable & IAsyncDisposable
public sealed class SesiKunciGudang(string kodeGudang, List<string> logAudit) : IDisposable
{
    public string KodeGudang { get; } = kodeGudang;
    private bool _disposed;

    public void CatatAktivitas(string aktivitas)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        logAudit.Add($"[{KodeGudang}] {aktivitas}");
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        logAudit.Add($"DISPOSED_SYNC:{KodeGudang}");
    }
}

public sealed class KoneksiAuditAsync(string target, List<string> logAudit) : IAsyncDisposable
{
    public async ValueTask CatatAsync(string eventText)
    {
        await Task.Yield();
        logAudit.Add($"ASYNC_LOG({target}):{eventText}");
    }

    public async ValueTask DisposeAsync()
    {
        await Task.Yield();
        logAudit.Add($"DISPOSED_ASYNC:{target}");
    }
}

public static class LayananErrorGudang
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    // Helper pembuktian stack trace: throw; vs throw ex;
    private static void LangkahDalamValidasi()
    {
        throw new InvalidOperationException("Gagal validasi internal di LangkahDalamValidasi");
    }

    public static void UjiRethrowBenar()
    {
        try
        {
            LangkahDalamValidasi();
        }
        catch (InvalidOperationException)
        {
            // Benar: mempertahankan stack trace asli LangkahDalamValidasi
            throw;
        }
    }

    public static void UjiRethrowRusak()
    {
        try
        {
            LangkahDalamValidasi();
        }
        catch (InvalidOperationException ex)
        {
#pragma warning disable CA2200 // Sengaja didemokan sebagai anti-pattern untuk membuktikan terhapusnya stack frame asal
            throw ex;
#pragma warning restore CA2200
        }
    }

    // Domain method memakai Result<decimal> (bukan exception) untuk stok kurang
    public static HasilOperasi<decimal> HitungNilaiAmbil(
        IReadOnlyDictionary<string, (int Stok, decimal Harga)> katalog,
        string sku,
        int qty)
    {
        if (qty <= 0)
        {
            return HasilOperasi<decimal>.Gagal("QTY_INVALID", "Jumlah pengambilan harus > 0.");
        }
        if (!katalog.TryGetValue(sku, out var info))
        {
            return HasilOperasi<decimal>.Gagal("SKU_TIDAK_ADA", $"SKU '{sku}' tidak ditemukan.");
        }
        if (info.Stok < qty)
        {
            return HasilOperasi<decimal>.Gagal("STOK_KURANG", $"Stok {sku} tersisa {info.Stok}, diminta {qty}.");
        }
        return HasilOperasi<decimal>.Ok(info.Harga * qty);
    }

    // Operasi infrastruktur melempar custom exception berantai (inner exception)
    public static void SinkronisasiEksternal(string sku, int stokTersedia, int qtyMinta)
    {
        if (stokTersedia < qtyMinta)
        {
            InvalidOperationException penyebab = new($"Defisit {qtyMinta - stokTersedia} unit di gudang utama");
            throw new StokGudangException("STOK_HABIS", sku, $"Sinkron gagal untuk {sku}", penyebab);
        }
    }
}
