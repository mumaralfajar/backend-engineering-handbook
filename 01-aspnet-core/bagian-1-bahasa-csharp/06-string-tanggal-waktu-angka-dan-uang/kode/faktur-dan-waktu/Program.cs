// File: faktur-dan-waktu/Program.cs
using System.Globalization;
using Belajar.UangWaktu.FakturDanWaktu;

Console.WriteLine("=== PT Jati Rekaan Furnitama — String, Tanggal-Waktu, Angka & Uang ===");

// 1. String immutability & StringBuilder
(bool refSama, string ringkasanSku) = PemrosesFaktur.DemoStringDanBuilder("SJ", ["JATI-KRS-01", "JATI-MJA-02"]);
Console.WriteLine($"String refSamaSetelahConcat={refSama} | StringBuilder='{ringkasanSku}'");

// 2. Culture id-ID vs InvariantCulture serta double vs decimal + MidpointRounding
decimal nilaiFaktur = 2_450_500m;
string teksId = nilaiFaktur.ToString("N2", PemrosesFaktur.IdCulture);
string teksInv = nilaiFaktur.ToString("N2", CultureInfo.InvariantCulture);
Console.WriteLine($"Format id-ID='{teksId}' vs Invariant='{teksInv}'");

(bool dblOk, bool decOk, decimal toEven, decimal away) = PemrosesFaktur.DemoPresisiDanPembulatan(12.5m);
decimal ppn = PemrosesFaktur.HitungPpnSebelasPersen(1_250_005m);
Console.WriteLine(
    $"0.1+0.2==0.3 -> double={dblOk}, decimal={decOk} | 12.5 ToEven={toEven}, AwayFromZero={away} | PPN={PemrosesFaktur.FormatRupiah(ppn)}");

// 3. DateTimeOffset UTC ke WIB / WITA / WIT
DateTimeOffset momenUtc = new(2026, 8, 17, 3, 30, 0, TimeSpan.Zero);
(string wib, string wita, string wit) = PemrosesFaktur.KonversiTigaZonaIndonesia(momenUtc);
Console.WriteLine($"UTC 03:30 -> WIB={wib} | WITA={wita} | WIT={wit}");

// 4. TimeProvider deterministik + DateOnly + TimeOnly
DateOnly terbit = new(2026, 8, 1);
WaktuPalsuProvider jamPalsu = new(new DateTimeOffset(2026, 8, 18, 2, 0, 0, TimeSpan.Zero)); // 09:00 WIB
(bool telat, int hariTelat, bool buka) = PemrosesFaktur.CekStatusFaktur(terbit, terminHari: 14, jamPalsu);
Console.WriteLine($"TimeProvider cek (terbit {terbit:yyyy-MM-dd}, termin 14h): telat={telat} ({hariTelat} hari), gudangBuka={buka}");

// 5. GeneratedRegex validasi faktur
if (PemrosesFaktur.TryParseKodeFaktur("INV-202608-0042", out string periode, out string urut))
{
    Console.WriteLine($"Regex faktur sah -> periode={periode}, urut={urut}");
}
bool gagalFormat = PemrosesFaktur.TryParseKodeFaktur("INV-2026-42", out _, out _);
Console.WriteLine($"Regex faktur tidak valid diterima={gagalFormat}");
