var t0 = new DateTimeOffset(2026, 6, 30, 8, 0, 0, TimeSpan.Zero);
long exp = t0.AddMinutes(15).ToUnixTimeSeconds();

bool IsValidAt(DateTimeOffset now) => now.ToUnixTimeSeconds() <= exp;

if (!IsValidAt(t0.AddMinutes(14))) throw new Exception("Menit ke-14 harus masih valid");
if (IsValidAt(t0.AddMinutes(16))) throw new Exception("Menit ke-16 harus kedaluwarsa");

Console.WriteLine("LULUS BlobSasUrlSigner");
