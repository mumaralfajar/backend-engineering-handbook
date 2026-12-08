using System.Globalization;

namespace Belajar.Variabel.Latihan4;

public static class Program
{
    public const decimal PersenPpn = 0.11m;
    public const decimal DiskonMemberPersen = 0.05m;
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        string? rawPelanggan;
        string? rawItem;
        string? rawQty;
        string? rawHarga;
        string? rawMember;

        if (args.Length >= 4)
        {
            rawPelanggan = args[0];
            rawItem = args[1];
            rawQty = args[2];
            rawHarga = args[3];
            rawMember = args.Length >= 5 ? args[4] : "false";
        }
        else
        {
            Console.Write("Nama Pelanggan : ");
            rawPelanggan = Console.ReadLine();
            Console.Write("Nama Furnitur  : ");
            rawItem = Console.ReadLine();
            Console.Write("Jumlah Unit    : ");
            rawQty = Console.ReadLine();
            Console.Write("Harga Satuan   : ");
            rawHarga = Console.ReadLine();
            Console.Write("Member (true/false)? ");
            rawMember = Console.ReadLine();
        }

        string pelanggan = string.IsNullOrWhiteSpace(rawPelanggan) ? "Tamu" : rawPelanggan.Trim();
        string item = string.IsNullOrWhiteSpace(rawItem) ? "Produk Jati" : rawItem.Trim();

        if (!int.TryParse(rawQty, NumberStyles.Integer, CultureInfo.InvariantCulture, out int qty) || qty <= 0)
        {
            Console.Error.WriteLine($"Error: jumlah unit tidak valid ('{rawQty}').");
            return 1;
        }

        if (!decimal.TryParse(rawHarga, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal harga) || harga <= 0m)
        {
            Console.Error.WriteLine($"Error: harga satuan harus lebih dari 0 ('{rawHarga}').");
            return 1;
        }

        bool isMember = false;
        if (!string.IsNullOrWhiteSpace(rawMember) && !bool.TryParse(rawMember.Trim(), out isMember))
        {
            Console.Error.WriteLine($"Error: status member harus true atau false ('{rawMember}').");
            return 1;
        }

        try
        {
            decimal subtotal = checked(qty * harga);
            decimal potongan = isMember
                ? Math.Round(subtotal * DiskonMemberPersen, 0, MidpointRounding.AwayFromZero)
                : 0m;
            decimal dpp = subtotal - potongan;
            decimal ppn = Math.Round(dpp * PersenPpn, 0, MidpointRounding.AwayFromZero);
            decimal total = checked(dpp + ppn);

            var wib = TimeZoneInfo.ConvertTime(
                DateTimeOffset.UtcNow,
                TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta"));

            Console.WriteLine($"""
                === Invoice PT Jati Rekaan Furnitama ===
                Tanggal   : {wib:dd MMM yyyy HH:mm} WIB
                Pelanggan : {pelanggan} (Member: {isMember})
                Item      : {item} x {qty}
                Subtotal  : {subtotal.ToString("C0", BudayaId)}
                Potongan  : -{potongan.ToString("C0", BudayaId)}
                PPN 11%   : {ppn.ToString("C0", BudayaId)}
                Total     : {total.ToString("C0", BudayaId)}
                """);
            return 0;
        }
        catch (OverflowException)
        {
            Console.Error.WriteLine("Error: nilai tagihan melebihi kapasitas decimal.");
            return 2;
        }
    }
}
