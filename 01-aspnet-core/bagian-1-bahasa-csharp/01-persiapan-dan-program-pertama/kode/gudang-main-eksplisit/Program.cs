// File: gudang-main-eksplisit/Program.cs
// Struktur Program + Main eksplisit yang sering ditemui di codebase enterprise .NET.

namespace Belajar.PersiapanEksplisit;

internal static class Program
{
    private static int Main(string[] args)
    {
        if (args.Length == 0)
        {
            Console.Error.WriteLine("Pemakaian: dotnet run -- <kode-gudang>");
            return 1;
        }

        string kodeGudang = args[0].Trim().ToUpperInvariant();
        decimal nilaiStokJati = 18_500_000m;

        Console.WriteLine($"[{kodeGudang}] Verifikasi awal persediaan selesai.");
        Console.WriteLine($"Saldo nilai bahan baku jati: Rp {nilaiStokJati:N0}");
        return 0;
    }
}
