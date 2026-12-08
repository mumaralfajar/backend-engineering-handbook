// File: alur-pesanan/ValidatorPesanan.cs
// Mendemonstrasikan guard clause (early return), switch statement vs switch expression
// (relational pattern + when), serta ternary operator pada aturan pesanan PT Jati Rekaan Furnitama.

namespace Belajar.ControlFlow.AlurPesanan;

public sealed record ItemAntrean(string Sku, string Kategori, int Qty, int BeratKgPerUnit, decimal HargaSatuan, bool Dibatalkan);

public static class ValidatorPesanan
{
    // Guard clauses: menyingkirkan kasus tidak valid lebih awal agar alur utama rata tanpa piramida if bersarang.
    public static string ValidasiKelayakan(string? kodeToko, int qty, decimal totalNilai, bool terverifikasiKredit)
    {
        if (string.IsNullOrWhiteSpace(kodeToko))
        {
            return "DITOLAK: kode diler wajib diisi.";
        }
        if (qty <= 0 || qty > 500)
        {
            return "DITOLAK: jumlah unit harus berada di rentang 1..500.";
        }
        if (totalNilai <= 0m)
        {
            return "DITOLAK: total nilai pesanan harus lebih dari 0.";
        }
        if (!terverifikasiKredit && totalNilai > 10_000_000m)
        {
            return "DITOLAK: pesanan di atas Rp 10 juta butuh verifikasi kredit diler.";
        }

        return "DISETUJUI";
    }

    // Modern switch expression dengan relational pattern + kondisi when
    public static string TentukanPrioritasKirim(string zonaKota, decimal nilaiOrder, bool ekspres) =>
        (zonaKota.Trim().ToUpperInvariant(), nilaiOrder, ekspres) switch
        {
            (_, _, true) when nilaiOrder >= 5_000_000m => "PRIORITAS_VIP_EKSPRES",
            ("JEPARA" or "SEMARANG" or "SURABAYA", >= 2_000_000m, _) => "ARMADA_INTERNAL_REGULER",
            (_, >= 5_000_000m, false) => "KARGO_PRIORITAS",
            (_, >= 500_000m, false) => "KARGO_STANDAR",
            _ => "MENUNGGU_KONSOLIDASI"
        };

    // Klasik switch statement masih dipakai bila tiap cabang memicu aksi prosedural multi-baris
    public static decimal HitungBiayaPacking(string kategori)
    {
        decimal biaya;
        switch (kategori.Trim().ToUpperInvariant())
        {
            case "KACA":
            case "CERMIN":
                biaya = 175_000m; // peti kayu penuh + busa pengaman
                break;
            case "JATI_BESAR":
                biaya = 120_000m;
                break;
            default:
                biaya = 45_000m;
                break;
        }
        return biaya;
    }
}
