using System.Security.Cryptography;
using System.Text;

byte[] key = RandomNumberGenerator.GetBytes(32);

string Encrypt(string plain)
{
    byte[] nonce = RandomNumberGenerator.GetBytes(12);
    byte[] src = Encoding.UTF8.GetBytes(plain);
    byte[] ct = new byte[src.Length];
    byte[] tag = new byte[16];
    using var gcm = new AesGcm(key, 16);
    gcm.Encrypt(nonce, src, ct, tag);
    return Convert.ToBase64String([.. nonce, .. tag, .. ct]);
}

string c1 = Encrypt("081234567890");
string c2 = Encrypt("081234567890");
if (c1 == c2) throw new Exception("Nonce acak harus menghasilkan ciphertext berbeda");

Console.WriteLine("LULUS PicContactCipher");
