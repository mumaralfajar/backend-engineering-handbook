// File: layanan-hitung/Program.cs
// Menjalankan demonstrasi seluruh konsep Modul 04 pada domain PT Jati Rekaan Furnitama.

using System.Globalization;

namespace Belajar.MethodDanFunction.LayananHitung;

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        Console.WriteLine("=== Demo Method & Function · PT Jati Rekaan Furnitama ===");

        // 1. Parameter 'in' dengan readonly struct
        var ukuranPapan = new DimensiBalok(200, 90, 4);
        long volumeCm3 = KalkulatorFurnitur.HitungVolumeCm3(in ukuranPapan);
        Console.WriteLine($"Volume papan (in struct): {volumeCm3.ToString("N0", BudayaId)} cm3");

        // 2. Named parameter, optional parameter, dan tuple return
        var ringkasan = KalkulatorFurnitur.HitungTagihan(
            hargaSatuan: 2_500_000m,
            qty: 2,
            diskonPersen: 10m);
        Console.WriteLine(
            $"Named + Tuple -> Subtotal={ringkasan.Subtotal.ToString("C0", BudayaId)}, PPN={ringkasan.Ppn.ToString("C0", BudayaId)}, Total={ringkasan.Total.ToString("C0", BudayaId)}");

        // 3. Overloading: params ReadOnlySpan<decimal> vs (biayaDasar, titik, tarif)
        decimal totalEkstraSpan = KalkulatorFurnitur.JumlahkanBiaya(120_000m, 45_000m, 80_000m);
        decimal totalAntar = KalkulatorFurnitur.JumlahkanBiaya(150_000m, 3, 25_000m);
        Console.WriteLine(
            $"Overload params Span -> {totalEkstraSpan.ToString("C0", BudayaId)} | Overload 3 arg -> {totalAntar.ToString("C0", BudayaId)}");

        // 4. ref & out (TryPotongStok mengubah variabel pemanggil langsung)
        int stokJepara = 12;
        bool berhasil = KalkulatorFurnitur.TryPotongStok(ref stokJepara, 5, out int sisa);
        Console.WriteLine($"ref/out TryPotongStok -> berhasil={berhasil}, stokJepara={stokJepara}, sisa={sisa}");

        // 5. Rekursi pohon komponen BOM (Bill of Materials)
        var mejaJati = new KomponenBom(
            "Meja Makan 6 Kursi", 1, 350_000m,
            new KomponenBom("Daun Meja Jati", 1, 1_200_000m),
            new KomponenBom(
                "Kaki Meja", 4, 50_000m,
                new KomponenBom("Baut Pengunci Kuningan", 2, 15_000m)));

        decimal biayaProduksi = KalkulatorFurnitur.HitungTotalBiayaBom(mejaJati);
        Console.WriteLine($"Rekursi BOM Meja Jati -> Biaya Produksi {biayaProduksi.ToString("C0", BudayaId)}");
        return 0;
    }
}
