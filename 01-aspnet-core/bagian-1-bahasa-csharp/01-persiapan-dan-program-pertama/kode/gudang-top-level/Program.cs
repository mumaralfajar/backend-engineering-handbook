// File: gudang-top-level/Program.cs
// Memakai top-level statements: compiler menghasilkan class Program dan method Main secara otomatis.

var zonaWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
var waktuUtc = DateTimeOffset.UtcNow;
var waktuWib = TimeZoneInfo.ConvertTime(waktuUtc, zonaWib);

string namaGudang = args.Length > 0 ? args[0] : "Gudang Jepara";

Console.WriteLine($"Ringkasan Operasional: {namaGudang}");
Console.WriteLine($"Runtime .NET         : {Environment.Version}");
Console.WriteLine($"Waktu UTC            : {waktuUtc:yyyy-MM-dd HH:mm:ss} UTC");
Console.WriteLine($"Waktu WIB            : {waktuWib:yyyy-MM-dd HH:mm:ss} WIB");
