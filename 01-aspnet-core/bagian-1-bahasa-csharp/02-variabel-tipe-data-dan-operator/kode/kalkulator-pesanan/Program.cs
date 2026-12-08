// File: kalkulator-pesanan/Program.cs
// Program interaktif / pipeline yang membaca pesanan PT Jati Rekaan Furnitama,
// mem-parse input secara aman dengan TryParse + InvariantCulture,
// dan memakai operator null-coalescing (?? / ??=), casting, serta interpolasi string.

using System.Globalization;

namespace Belajar.Variabel.KalkulatorPesanan;

public static class Program
{
    public const decimal PersenPpn = 0.11m;
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        string? rawNama;
        string? rawQty;
        string? rawHarga;
        string? rawDiskon;

        if (args.Length >= 3)
        {
            rawNama = args[0];
            rawQty = args[1];
            rawHarga = args[2];
            rawDiskon = args.Length >= 4 ? args[3] : null;
        }
        else
        {
            Console.Write("Nama furnitur : ");
            rawNama = Console.ReadLine();
            Console.Write("Jumlah unit   : ");
            rawQty = Console.ReadLine();
            Console.Write("Harga satuan  : ");
            rawHarga = Console.ReadLine();
            Console.Write("Diskon nominal (kosongkan jika 0): ");
            rawDiskon = Console.ReadLine();
        }

        // Null-coalescing & trimming untuk menjaga data tidak null
        string namaBarang = string.IsNullOrWhiteSpace(rawNama) ? "Item Tanpa Nama" : rawNama.Trim();

        if (!int.TryParse(rawQty, NumberStyles.Integer, CultureInfo.InvariantCulture, out int qty) || qty <= 0)
        {
            Console.Error.WriteLine($"Error: jumlah unit tidak valid ('{rawQty}'). Masukkan bilangan bulat > 0.");
            return 1;
        }

        if (!decimal.TryParse(rawHarga, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal hargaSatuan) || hargaSatuan < 0m)
        {
            Console.Error.WriteLine($"Error: harga satuan tidak valid ('{rawHarga}').");
            return 1;
        }

        decimal? diskonOpsional = null;
        if (!string.IsNullOrWhiteSpace(rawDiskon))
        {
            if (!decimal.TryParse(rawDiskon, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal nilaiDiskon) || nilaiDiskon < 0m)
            {
                Console.Error.WriteLine($"Error: diskon tidak valid ('{rawDiskon}').");
                return 1;
            }
            diskonOpsional = nilaiDiskon;
        }

        // ?? memberi nilai default saat nullable bernilai null; ??= mengisi ulang variabel nullable bila masih null
        decimal diskonTerpasang = diskonOpsional ?? 0m;
        diskonOpsional ??= 0m;

        // Perbedaan pembagian integer vs decimal
        int rataBulatSalah = 5 / 2; // 2 (pecahan terpotong)
        decimal rasioDecimal = (decimal)qty / (qty + 1); // explicit cast mencegah pembagian integer

        decimal subtotal = checked(qty * hargaSatuan);
        if (diskonTerpasang > subtotal)
        {
            Console.Error.WriteLine("Error: diskon tidak boleh melebihi subtotal.");
            return 2;
        }

        decimal dasarPajak = subtotal - diskonTerpasang;
        decimal ppn = Math.Round(dasarPajak * PersenPpn, 0, MidpointRounding.AwayFromZero);
        decimal totalBayar = dasarPajak + ppn;

        var wibZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        var waktuCetak = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, wibZone);

        string ringkasan = $"""
            === Ringkasan Pesanan · PT Jati Rekaan Furnitama ===
            Waktu Cetak  : {waktuCetak:dd MMM yyyy HH:mm} WIB
            Barang       : {namaBarang}
            Kuantitas    : {qty} unit (rasio demo: {rasioDecimal:F2}, 5/2 int = {rataBulatSalah})
            Harga Satuan : {hargaSatuan.ToString("C0", BudayaId)}
            Subtotal     : {subtotal.ToString("C0", BudayaId)}
            Diskon       : -{diskonTerpasang.ToString("C0", BudayaId)} (default flag: {diskonOpsional})
            PPN (11%)    : {ppn.ToString("C0", BudayaId)}
            Total Bayar  : {totalBayar.ToString("C0", BudayaId)}
            """;

        Console.WriteLine(ringkasan);
        return 0;
    }
}
