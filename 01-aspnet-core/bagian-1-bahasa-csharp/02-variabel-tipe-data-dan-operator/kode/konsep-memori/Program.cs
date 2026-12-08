// File: konsep-memori/Program.cs
// Mendemonstrasikan konstanta (const vs readonly), 7 tipe bawaan utama,
// value type vs reference type, inferensi var, serta overflow checking.

using System.Globalization;

namespace Belajar.Variabel.KonsepMemori;

internal static class AturanGudang
{
    // const wajib bernilai tetap sejak waktu kompilasi (compile-time constant).
    public const decimal TarifPpn = 0.11m;
    public const int MaksQtyPerBaris = 500;

    // static readonly ditentukan saat runtime ketika tipe dimuat ke CLR.
    public static readonly string WaktuMulaiWib = KonversiWib(DateTimeOffset.UtcNow);

    public static string KonversiWib(DateTimeOffset waktuUtc)
    {
        var zonaWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        return TimeZoneInfo.ConvertTime(waktuUtc, zonaWib)
            .ToString("yyyy-MM-dd HH:mm 'WIB'", CultureInfo.InvariantCulture);
    }
}

internal struct KoordinatRak
{
    public int Lorong;
    public int Tingkat;
}

internal sealed class KartuStokClass
{
    public readonly string KodeSku;
    public int JumlahStok;

    public KartuStokClass(string kodeSku, int jumlahStok)
    {
        // readonly boleh diisi di dalam constructor saat runtime.
        KodeSku = kodeSku;
        JumlahStok = jumlahStok;
    }
}

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        // 1. Tujuh tipe data bawaan C# yang paling sering dipakai di backend
        int stokAwal = 24;
        long totalGramMuatan = 1_450_000L;
        double toleransiKelembaban = 12.5;
        decimal hargaSatuan = 1_250_000.00m; // Akhiran 'm' menandakan decimal, bukan double
        bool siapKirim = true;
        char gradeKayu = 'A';
        string namaProduk = "Meja Makan Jati 6 Kursi";

        // Null-conditional (?.) dan null-coalescing (??) pada nilai opsional
        string? catatanRak = null;
        int panjangCatatan = catatanRak?.Length ?? 0;

        Console.WriteLine($"Produk : {namaProduk} (Grade {gradeKayu})");
        Console.WriteLine(
            $"Stok   : {stokAwal} unit | Berat: {totalGramMuatan.ToString("N0", BudayaId)} g | Kadar air: {toleransiKelembaban.ToString("F1", CultureInfo.InvariantCulture)}%");
        Console.WriteLine(
            $"Harga  : Rp {hargaSatuan.ToString("N2", BudayaId)} | PPN const: {(AturanGudang.TarifPpn * 100m).ToString("F0", CultureInfo.InvariantCulture)}% | Siap: {siapKirim} | Catatan len: {panjangCatatan}");

        // 2. Presisi double vs decimal pada penjumlahan pecahan berbasis desimal
        double hasilDouble = 0.1 + 0.2;
        decimal hasilDecimal = 0.1m + 0.2m;
        Console.WriteLine($"double 0.1 + 0.2  = {hasilDouble.ToString("R", CultureInfo.InvariantCulture)} (== 0.3? {hasilDouble == 0.3})");
        Console.WriteLine($"decimal 0.1 + 0.2 = {hasilDecimal.ToString(CultureInfo.InvariantCulture)} (== 0.3m? {hasilDecimal == 0.3m})");

        // 3. Value type menyalin nilai, reference type menyalin alamat objek di heap
        KoordinatRak rakA = new() { Lorong = 3, Tingkat = 2 };
        KoordinatRak rakB = rakA;
        rakB.Lorong = 9;
        Console.WriteLine($"Value type (struct) -> rakA.Lorong={rakA.Lorong}, rakB.Lorong={rakB.Lorong}");

        var kartu1 = new KartuStokClass("JTI-MJ-001", 24);
        var kartu2 = kartu1;
        kartu2.JumlahStok = 10;
        Console.WriteLine($"Reference type (class) -> kartu1={kartu1.JumlahStok}, kartu2={kartu2.JumlahStok}");

        // 4. Immutability pada string: operasi menghasilkan string baru di heap
        string cabang = "Jepara";
        string cabangBesar = cabang.ToUpperInvariant();
        Console.WriteLine($"string immutable -> asli='{cabang}', baru='{cabangBesar}'");

        // 5. Inferensi tipe var mengikuti literal di sisi kanan
        var literalTanpaM = 1500.50;  // compiler menyimpulkan System.Double
        var literalDenganM = 1500.50m; // compiler menyimpulkan System.Decimal
        Console.WriteLine($"var 1500.50 -> {literalTanpaM.GetType().Name}, var 1500.50m -> {literalDenganM.GetType().Name}");

        // 6. checked mendeteksi overflow integer alih-alih wraparound diam-diam
        int batasMax = int.MaxValue;
        int wrapUnchecked = unchecked(batasMax + 1);
        Console.WriteLine($"unchecked MaxValue + 1 = {wrapUnchecked}");
        try
        {
            int hasilChecked = checked(batasMax + 1);
            Console.WriteLine(hasilChecked);
        }
        catch (OverflowException)
        {
            Console.WriteLine("checked(MaxValue + 1) melempar OverflowException (aman!).");
        }

        return 0;
    }
}
