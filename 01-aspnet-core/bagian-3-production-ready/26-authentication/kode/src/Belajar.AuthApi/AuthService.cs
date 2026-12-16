using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Belajar.AuthApi;

public sealed record AuthClaims(string Sub, string Role, string CompanyCode, long ExpUnix);
public sealed record TokenPair(string AccessToken, string RefreshToken, long ExpiresAtUnix);

public sealed class AuthService
{
    private sealed record RefreshRecord(string Sub, string Role, string CompanyCode, string FamilyId, bool Used);

    private readonly TimeProvider _time;
    private readonly byte[] _hmacKey = Encoding.UTF8.GetBytes("jrf-erp-auth-signing-key-32bytes!");
    private readonly ConcurrentDictionary<string, string> _users = new();
    private readonly ConcurrentDictionary<string, RefreshRecord> _refreshTokens = new();
    private readonly ConcurrentDictionary<string, bool> _revokedFamilies = new();

    public AuthService(TimeProvider time)
    {
        _time = time;
        _users["purchasing.jrf"] = HashPassword("JrfSandi!2026");
    }

    public static string HashPassword(string password)
    {
        byte[] salt = RandomNumberGenerator.GetBytes(16);
        byte[] hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return $"{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
    }

    public static bool VerifyPassword(string password, string stored)
    {
        string[] parts = stored.Split('.');
        if (parts.Length != 2) return false;
        byte[] salt = Convert.FromBase64String(parts[0]);
        byte[] expected = Convert.FromBase64String(parts[1]);
        byte[] actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return CryptographicOperations.FixedTimeEquals(expected, actual);
    }

    public TokenPair? Login(string username, string password, string role = "StafPurchasing", string companyCode = "JRF")
    {
        if (!_users.TryGetValue(username, out string? stored) || !VerifyPassword(password, stored))
            return null;

        string familyId = Guid.NewGuid().ToString("N");
        return IssuePair(username, role, companyCode, familyId);
    }

    public TokenPair? Refresh(string refreshToken)
    {
        if (!_refreshTokens.TryGetValue(refreshToken, out RefreshRecord? rec))
            return null;

        if (_revokedFamilies.ContainsKey(rec.FamilyId))
            return null;

        if (rec.Used)
        {
            _revokedFamilies[rec.FamilyId] = true;
            return null;
        }

        _refreshTokens[refreshToken] = rec with { Used = true };
        return IssuePair(rec.Sub, rec.Role, rec.CompanyCode, rec.FamilyId);
    }

    public AuthClaims? VerifyAccessToken(string? authHeader)
    {
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.Ordinal))
            return null;

        string token = authHeader["Bearer ".Length..].Trim();
        string[] parts = token.Split('.');
        if (parts.Length != 2) return null;

        byte[] expectedSig = ComputeHmac(parts[0]);
        byte[] actualSig = Encoding.UTF8.GetBytes(parts[1]);
        if (!CryptographicOperations.FixedTimeEquals(expectedSig, actualSig))
            return null;

        byte[] jsonBytes = Base64UrlDecode(parts[0]);
        AuthClaims? claims = JsonSerializer.Deserialize<AuthClaims>(jsonBytes);
        if (claims is null || _time.GetUtcNow().ToUnixTimeSeconds() > claims.ExpUnix)
            return null;

        return claims;
    }

    private TokenPair IssuePair(string sub, string role, string companyCode, string familyId)
    {
        long exp = _time.GetUtcNow().AddMinutes(15).ToUnixTimeSeconds();
        string payload = Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(new AuthClaims(sub, role, companyCode, exp)));
        string sig = Encoding.UTF8.GetString(ComputeHmac(payload));
        string refresh = Guid.NewGuid().ToString("N");
        _refreshTokens[refresh] = new RefreshRecord(sub, role, companyCode, familyId, false);
        return new TokenPair($"{payload}.{sig}", refresh, exp);
    }

    private byte[] ComputeHmac(string data)
    {
        using var hmac = new HMACSHA256(_hmacKey);
        return Encoding.UTF8.GetBytes(Base64UrlEncode(hmac.ComputeHash(Encoding.UTF8.GetBytes(data))));
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string s)
    {
        string padded = s.Replace('-', '+').Replace('_', '/');
        padded = padded.PadRight(padded.Length + (4 - padded.Length % 4) % 4, '=');
        return Convert.FromBase64String(padded);
    }
}
