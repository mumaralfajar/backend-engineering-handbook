using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MiniErp.Api;

public sealed record M2Principal(string Sub, string Role, string CompanyCode, long ExpUnix);
public sealed record M2AuditEntry(long Seq, string Actor, string EntityId, string BeforeVal, string AfterVal);

public sealed class ErpM2AuthSecurityService
{
    private sealed record CachedItem(string Code, decimal Price, DateTimeOffset ExpUtc);
    private sealed class RateWindow { public long Min; public int Count; }

    private readonly TimeProvider _time;
    private readonly byte[] _jwtSecret = Encoding.UTF8.GetBytes("jrf-minierp-m2-jwt-secret-key-32!");
    private readonly byte[] _aesKey = Encoding.UTF8.GetBytes("jrf-minierp-m2-aes-256-key-32bt!");
    private readonly ConcurrentDictionary<string, string> _poCompanies = new(new Dictionary<string, string>
    {
        ["PO-JRF-001"] = "JRF",
        ["PO-ROTAN-001"] = "ROTAN"
    });
    private readonly ConcurrentDictionary<string, decimal> _itemSource = new(new Dictionary<string, decimal> { ["MM-160"] = 1_500_000m });
    private readonly ConcurrentDictionary<string, CachedItem> _itemCache = new();
    private readonly ConcurrentDictionary<string, RateWindow> _rateLimits = new();
    private readonly List<M2AuditEntry> _audits = [];
    private readonly object _auditSync = new();
    private int _itemSourceReads;

    public ErpM2AuthSecurityService(TimeProvider time) => _time = time;
    public int ItemSourceReads => Volatile.Read(ref _itemSourceReads);

    public string IssueToken(string sub, string role, string companyCode)
    {
        long exp = _time.GetUtcNow().AddMinutes(15).ToUnixTimeSeconds();
        string payload = Convert.ToBase64String(JsonSerializer.SerializeToUtf8Bytes(new M2Principal(sub, role, companyCode, exp)));
        string sig = Hmac(payload);
        return $"{payload}.{sig}";
    }

    public M2Principal VerifyToken(string? authHeader)
    {
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.Ordinal))
            throw new UnauthorizedAccessException("Token Bearer wajib ada");

        string[] parts = authHeader["Bearer ".Length..].Trim().Split('.');
        if (parts.Length != 2) throw new UnauthorizedAccessException("Format token tidak valid");

        byte[] expSig = Encoding.UTF8.GetBytes(Hmac(parts[0]));
        byte[] actSig = Encoding.UTF8.GetBytes(parts[1]);
        if (expSig.Length != actSig.Length || !CryptographicOperations.FixedTimeEquals(expSig, actSig))
            throw new UnauthorizedAccessException("Signature token tidak valid");

        M2Principal p = JsonSerializer.Deserialize<M2Principal>(Convert.FromBase64String(parts[0]))!;
        if (_time.GetUtcNow().ToUnixTimeSeconds() > p.ExpUnix)
            throw new UnauthorizedAccessException("Token kedaluwarsa");
        return p;
    }

    public bool CanAccessPo(string poId, string actorCompany) =>
        _poCompanies.TryGetValue(poId, out string? owner) && owner == actorCompany;

    public void EnsureManagerLevel(M2Principal actor, decimal prTotal)
    {
        if (prTotal > 10_000_000m && actor.Role != "ManajerPurchasing" && actor.Role != "Direktur")
            throw new InvalidOperationException($"Role {actor.Role} tidak cukup untuk PR > Rp10.000.000");
    }

    public bool TryConsumeRateLimit(string actorSub, int maxPerMinute = 3)
    {
        long win = _time.GetUtcNow().ToUnixTimeSeconds() / 60L;
        RateWindow w = _rateLimits.GetOrAdd(actorSub, _ => new RateWindow());
        lock (w)
        {
            if (w.Min != win) { w.Min = win; w.Count = 0; }
            if (w.Count >= maxPerMinute) return false;
            w.Count++;
            return true;
        }
    }

    public (string Encrypted, string Masked) ProtectContact(string actor, string customerId, string phone)
    {
        byte[] nonce = RandomNumberGenerator.GetBytes(12);
        byte[] plain = Encoding.UTF8.GetBytes(phone);
        byte[] ct = new byte[plain.Length];
        byte[] tag = new byte[16];
        using var gcm = new AesGcm(_aesKey, 16);
        gcm.Encrypt(nonce, plain, ct, tag);
        string enc = Convert.ToBase64String([.. nonce, .. tag, .. ct]);
        string masked = phone.Length <= 8 ? "****" : $"{phone[..4]}****{phone[^4..]}";
        lock (_auditSync)
        {
            _audits.Add(new M2AuditEntry(_audits.Count + 1L, actor, customerId, "-", masked));
        }
        return (enc, masked);
    }

    public IReadOnlyList<M2AuditEntry> GetAudits() { lock (_auditSync) return [.. _audits]; }

    public decimal GetItemPriceCached(string code)
    {
        DateTimeOffset now = _time.GetUtcNow();
        if (_itemCache.TryGetValue(code, out CachedItem? c) && now < c.ExpUtc)
            return c.Price;

        Interlocked.Increment(ref _itemSourceReads);
        decimal price = _itemSource[code];
        _itemCache[code] = new CachedItem(code, price, now.AddMinutes(5));
        return price;
    }

    public void UpdateItemPriceAndEvict(string actor, string code, decimal newPrice)
    {
        decimal old = _itemSource.GetValueOrDefault(code, 0m);
        _itemSource[code] = newPrice;
        _itemCache.TryRemove(code, out _);
        lock (_auditSync)
        {
            _audits.Add(new M2AuditEntry(_audits.Count + 1L, actor, code, old.ToString("0"), newPrice.ToString("0")));
        }
    }

    private string Hmac(string payload)
    {
        using var h = new HMACSHA256(_jwtSecret);
        return Convert.ToHexStringLower(h.ComputeHash(Encoding.UTF8.GetBytes(payload)));
    }
}
