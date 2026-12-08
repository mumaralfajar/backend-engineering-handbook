// File: alur-pesanan/Program.cs
// Menjalankan demonstrasi ternary, guard clause, switch expression, foreach + continue + break,
// for berindeks, while dengan batas iterasi, serta do-while.

using System.Globalization;

namespace Belajar.ControlFlow.AlurPesanan;

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        string kodeToko = args.Length > 0 ? args[0] : "DLR-SBY-01";
        string kotaTujuan = args.Length > 1 ? args[1] : "Surabaya";
        bool modeEkspres = args.Length > 2 && bool.TryParse(args[2], out bool ek) && ek;

        var antrean = new List<ItemAntrean>
        {
            new("JTI-MJ-01", "JATI_BESAR", 2, 45, 3_500_000m, false),
            new("JTI-KR-02", "STANDAR", 4, 10, 650_000m, true),     // dibatalkan -> dilewati continue
            new("JTI-CR-03", "CERMIN", 1, 25, 1_800_000m, false),
            new("JTI-LM-04", "JATI_BESAR", 3, 70, 4_200_000m, false) // melebihi sisa kapasitas -> break
        };

        const int kapasitasTrukKg = 150;
        int totalBeratKg = 0;
        int totalUnitTermuat = 0;
        decimal totalNilaiMuatan = 0m;
        decimal totalPacking = 0m;

        Console.WriteLine("=== Simulasi Pemuatan Truk · PT Jati Rekaan Furnitama ===");

        // 1. foreach dengan continue (skip item batal) & break (berhenti saat kapasitas penuh)
        foreach (ItemAntrean item in antrean)
        {
            if (item.Dibatalkan)
            {
                Console.WriteLine($"[SKIP] {item.Sku} dibatalkan (continue).");
                continue;
            }

            int beratBaris = item.Qty * item.BeratKgPerUnit;
            if (totalBeratKg + beratBaris > kapasitasTrukKg)
            {
                Console.WriteLine($"[STOP] {item.Sku} ({beratBaris} kg) melewati batas {kapasitasTrukKg} kg (break).");
                break;
            }

            decimal nilaiBaris = item.Qty * item.HargaSatuan;
            string statusValid = ValidatorPesanan.ValidasiKelayakan(kodeToko, item.Qty, nilaiBaris, terverifikasiKredit: true);
            if (!statusValid.StartsWith("DISETUJUI", StringComparison.Ordinal))
            {
                Console.WriteLine($"[TOLAK] {item.Sku}: {statusValid}");
                continue;
            }

            totalBeratKg += beratBaris;
            totalUnitTermuat += item.Qty;
            totalNilaiMuatan += nilaiBaris;
            totalPacking += ValidatorPesanan.HitungBiayaPacking(item.Kategori);
            Console.WriteLine($"[MUAT] {item.Sku} x{item.Qty} ({beratBaris} kg) -> {nilaiBaris.ToString("C0", BudayaId)}");
        }

        // 2. Ternary operator & switch expression
        string kategoriBeban = totalBeratKg >= 100 ? "MUATAN_BERAT" : "MUATAN_RINGAN";
        string prioritas = ValidatorPesanan.TentukanPrioritasKirim(kotaTujuan, totalNilaiMuatan, modeEkspres);

        // 3. for klasik untuk mencetak jadwal pemeriksaan 3 segel gudang
        Console.Write("Segel QC   : ");
        for (int segel = 1; segel <= 3; segel++)
        {
            Console.Write(segel < 3 ? $"#0{segel}, " : $"#0{segel}");
        }
        Console.WriteLine();

        // 4. while dengan batas maksimum iterasi untuk simulasi konfirmasi manifest berulang
        int percobaanKirimNotifikasi = 0;
        const int maksPercobaan = 3;
        bool notifikasiTerkirim = false;
        while (percobaanKirimNotifikasi < maksPercobaan && !notifikasiTerkirim)
        {
            percobaanKirimNotifikasi++;
            if (percobaanKirimNotifikasi == 2)
            {
                notifikasiTerkirim = true; // simulasi sukses di percobaan ke-2
            }
        }

        // 5. do-while memastikan pengecekan manifest berjalan minimal 1 kali
        int cekMinimalSatuKali = 0;
        do
        {
            cekMinimalSatuKali++;
        } while (cekMinimalSatuKali < 1);

        Console.WriteLine(
            $"Ringkasan  : {totalUnitTermuat} unit | {totalBeratKg} kg ({kategoriBeban}) | Prioritas: {prioritas}");
        Console.WriteLine(
            $"Nilai/Pack : {totalNilaiMuatan.ToString("C0", BudayaId)} + Packing {totalPacking.ToString("C0", BudayaId)} | Notif attempt: {percobaanKirimNotifikasi}");
        return totalUnitTermuat > 0 ? 0 : 1;
    }
}
