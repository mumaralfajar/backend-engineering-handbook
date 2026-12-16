using System.Security.Cryptography;
using System.Text;

byte[] secret = Encoding.UTF8.GetBytes("jrf-webhook-key");
string payload = """{"eventId":"wh-1","status":"DELIVERED"}""";

using var hmac = new HMACSHA256(secret);
string sig = Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(payload)));

bool Verify(string body, string provided)
{
    byte[] exp = Encoding.UTF8.GetBytes(Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(body))));
    byte[] act = Encoding.UTF8.GetBytes(provided);
    return exp.Length == act.Length && CryptographicOperations.FixedTimeEquals(exp, act);
}

if (!Verify(payload, sig)) throw new Exception("Signature valid harus lulus");
if (Verify(payload, "0000")) throw new Exception("Signature salah wajib ditolak");

Console.WriteLine("LULUS CourierWebhookSigner");
