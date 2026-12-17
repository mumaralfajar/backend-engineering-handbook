using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace Belajar.AuthApi;

public sealed record AuthClaims(string Sub, string Role, string CompanyCode, long ExpUnix);
public sealed record TokenPair(string AccessToken, string RefreshToken, long ExpiresAtUnix);

public sealed class AuthService
{
    private sealed record RefreshRecord(string Sub, string Role, string CompanyCode, string FamilyId, bool Used);

    private readonly TimeProvider _time;
    private readonly byte[] _signingKey;
    private readonly string _issuer;
    private readonly string _audience;
    private readonly PasswordHasher<string> _passwordHasher = new();
    private readonly ConcurrentDictionary<string, string> _users = new();
    private readonly ConcurrentDictionary<string, RefreshRecord> _refreshTokens = new();
    private readonly ConcurrentDictionary<string, bool> _revokedFamilies = new();

    public AuthService(TimeProvider time, IConfiguration configuration)
    {
        _time = time;
        string secret = configuration["Auth:SigningKey"] ?? "dev-only-jrf-erp-auth-signing-key-32b!";
        _signingKey = Encoding.UTF8.GetBytes(secret);
        _issuer = configuration["Auth:Issuer"] ?? "jrf-erp-auth";
        _audience = configuration["Auth:Audience"] ?? "jrf-erp-api";
        _users["purchasing.jrf"] = _passwordHasher.HashPassword("purchasing.jrf", "JrfSandi!2026");
    }

    public bool VerifyPassword(string username, string password, string storedHash) =>
        _passwordHasher.VerifyHashedPassword(username, storedHash, password) != PasswordVerificationResult.Failed;

    public TokenPair? Login(string username, string password, string role = "StafPurchasing", string companyCode = "JRF")
    {
        if (!_users.TryGetValue(username, out string? stored) || !VerifyPassword(username, password, stored))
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

    private TokenPair IssuePair(string sub, string role, string companyCode, string familyId)
    {
        DateTime now = _time.GetUtcNow().UtcDateTime;
        DateTime expires = now.AddMinutes(15);
        long expUnix = new DateTimeOffset(expires, TimeSpan.Zero).ToUnixTimeSeconds();

        var creds = new SigningCredentials(new SymmetricSecurityKey(_signingKey), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: _issuer,
            audience: _audience,
            claims:
            [
                new Claim("sub", sub),
                new Claim("role", role),
                new Claim("company", companyCode),
            ],
            notBefore: now,
            expires: expires,
            signingCredentials: creds);

        string accessToken = new JwtSecurityTokenHandler().WriteToken(token);
        string refresh = Guid.NewGuid().ToString("N");
        _refreshTokens[refresh] = new RefreshRecord(sub, role, companyCode, familyId, false);
        return new TokenPair(accessToken, refresh, expUnix);
    }
}
