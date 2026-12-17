using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;

namespace Belajar.SecurityApi;

public sealed record StoredContact(string PicName, string PhoneEncrypted, string MaskedPhone, string BlindIndex);
public sealed record AuditRecord(long Seq, string ActorSub, string EntityId, string BeforeVal, string AfterVal, DateTimeOffset AtUtc);

public sealed class SecurityHardeningService
{
    private sealed class WindowCounter
    {
        public long WindowMinute;
        public int Count;
    }

    private readonly TimeProvider _time;
    private readonly byte[] _aesKey;
    private readonly byte[] _hmacKey;
    private readonly ConcurrentDictionary<string, StoredContact> _contacts = new();
    private readonly ConcurrentDictionary<string, decimal> _creditLimits = new(new Dictionary<string, decimal> { ["CUST-01"] = 50_000_000m });
    private readonly List<AuditRecord> _audits = [];
    private readonly ConcurrentDictionary<string, WindowCounter> _buckets = new();
    private readonly object _auditLock = new();

    public SecurityHardeningService(TimeProvider time, IConfiguration configuration)
    {
        _time = time;
        _aesKey = DecodeKey(configuration["Security:AesKeyBase64"], "Security:AesKeyBase64");
        _hmacKey = DecodeKey(configuration["Security:HmacKeyBase64"], "Security:HmacKeyBase64");
    }

    private static byte[] DecodeKey(string? base64, string name)
    {
        if (string.IsNullOrWhiteSpace(base64))
        {
            throw new InvalidOperationException($"Konfigurasi {name} wajib diisi dari Secret Manager / environment.");
        }
        byte[] key = Convert.FromBase64String(base64);
        if (key.Length != 32)
        {
            throw new InvalidOperationException($"Konfigurasi {name} harus tepat 32 byte (256-bit).");
        }
        return key;
    }

    public (bool Allowed, long RetryAfterSec) TryConsumeWrite(string actorSub, int limitPerMinute = 3)
    {
        long nowSec = _time.GetUtcNow().ToUnixTimeSeconds();
        long win = nowSec / 60L;
        WindowCounter c = _buckets.GetOrAdd(actorSub, _ => new WindowCounter());
        lock (c)
        {
            if (c.WindowMinute != win)
            {
                c.WindowMinute = win;
                c.Count = 0;
            }
            if (c.Count >= limitPerMinute)
            {
                long retry = Math.Max(1L, ((win + 1) * 60L) - nowSec);
                return (false, retry);
            }
            c.Count++;
            return (true, 0L);
        }
    }

    public StoredContact RegisterContact(string actorSub, string picName, string phone)
    {
        string encrypted = EncryptAesGcm(phone);
        string idx = ComputeBlindIndex(phone);
        string masked = MaskPhone(phone);
        var rec = new StoredContact(picName, encrypted, masked, idx);
        _contacts[idx] = rec;
        AppendAudit(actorSub, idx, "-", $"PIC:{picName}:{masked}");
        return rec;
    }

    public StoredContact? FindByPhone(string phone) =>
        _contacts.TryGetValue(ComputeBlindIndex(phone), out var rec) ? rec : null;

    public decimal UpdateCreditLimit(string actorSub, string customerId, decimal newLimit)
    {
        decimal before = _creditLimits.GetValueOrDefault(customerId, 0m);
        _creditLimits[customerId] = newLimit;
        AppendAudit(actorSub, customerId, before.ToString("0"), newLimit.ToString("0"));
        return newLimit;
    }

    public IReadOnlyList<AuditRecord> GetAudits()
    {
        lock (_auditLock) return [.. _audits];
    }

    public string EncryptAesGcm(string plaintext)
    {
        byte[] nonce = RandomNumberGenerator.GetBytes(12);
        byte[] plainBytes = Encoding.UTF8.GetBytes(plaintext);
        byte[] cipher = new byte[plainBytes.Length];
        byte[] tag = new byte[16];
        using var aes = new AesGcm(_aesKey, 16);
        aes.Encrypt(nonce, plainBytes, cipher, tag);
        byte[] combined = new byte[12 + 16 + cipher.Length];
        Buffer.BlockCopy(nonce, 0, combined, 0, 12);
        Buffer.BlockCopy(tag, 0, combined, 12, 16);
        Buffer.BlockCopy(cipher, 0, combined, 28, cipher.Length);
        return Convert.ToBase64String(combined);
    }

    public string DecryptAesGcm(string encoded)
    {
        byte[] combined = Convert.FromBase64String(encoded);
        byte[] nonce = combined[..12];
        byte[] tag = combined[12..28];
        byte[] cipher = combined[28..];
        byte[] plain = new byte[cipher.Length];
        using var aes = new AesGcm(_aesKey, 16);
        aes.Decrypt(nonce, cipher, tag, plain);
        return Encoding.UTF8.GetString(plain);
    }

    public string ComputeBlindIndex(string phone)
    {
        using var hmac = new HMACSHA256(_hmacKey);
        return Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(phone)));
    }

    public static string MaskPhone(string phone) =>
        phone.Length <= 8 ? "****" : $"{phone[..4]}****{phone[^4..]}";

    private void AppendAudit(string actorSub, string entityId, string beforeVal, string afterVal)
    {
        lock (_auditLock)
        {
            _audits.Add(new AuditRecord(_audits.Count + 1L, actorSub, entityId, beforeVal, afterVal, _time.GetUtcNow()));
        }
    }
}
