using System.Security.Cryptography;

byte[] salt = RandomNumberGenerator.GetBytes(16);
byte[] hash = Rfc2898DeriveBytes.Pbkdf2("JrfSandi!2026", salt, 100_000, HashAlgorithmName.SHA256, 32);
byte[] checkOk = Rfc2898DeriveBytes.Pbkdf2("JrfSandi!2026", salt, 100_000, HashAlgorithmName.SHA256, 32);
byte[] checkBad = Rfc2898DeriveBytes.Pbkdf2("Salah!123", salt, 100_000, HashAlgorithmName.SHA256, 32);

if (!CryptographicOperations.FixedTimeEquals(hash, checkOk))
    throw new Exception("Password cocok harus lulus");
if (CryptographicOperations.FixedTimeEquals(hash, checkBad))
    throw new Exception("Password salah harus ditolak");

Console.WriteLine("LULUS PasswordHashVerifier");
