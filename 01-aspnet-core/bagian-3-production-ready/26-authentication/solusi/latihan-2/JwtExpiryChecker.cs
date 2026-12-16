var t0 = new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero);
long expUnix = t0.AddMinutes(15).ToUnixTimeSeconds();

bool IsExpired(DateTimeOffset now) => now.ToUnixTimeSeconds() > expUnix;

if (IsExpired(t0.AddMinutes(14)))
    throw new Exception("Token pada menit ke-14 belum boleh kedaluwarsa");
if (!IsExpired(t0.AddMinutes(16)))
    throw new Exception("Token pada menit ke-16 harus kedaluwarsa");

Console.WriteLine("LULUS JwtExpiryChecker");
