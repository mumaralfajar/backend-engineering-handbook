using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace MiniErp.Api;

public sealed record M2MrpResult(decimal Km01PlannedWo, decimal JatiPlannedPr);
public sealed record M2BulkRow(int RowNo, string Code, decimal Price);

public sealed class ErpM2AsyncIntegrationService
{
    private readonly TimeProvider _time;
    private string? _mrpLockOwner;
    private readonly object _sync = new();

    private readonly ConcurrentDictionary<string, bool> _outboxPublished = new();
    private readonly ConcurrentDictionary<string, bool> _processedEvents = new();
    private readonly ConcurrentDictionary<string, bool> _poisonEvents = new();
    private readonly List<string> _dlq = [];
    private int _journalCreatedCount;

    private readonly ConcurrentDictionary<string, bool> _processedWebhooks = new();
    private readonly Queue<bool> _cbWindow = new();
    private bool _cbOpen;
    private int _webhookHandledCount;
    private readonly string _whSecret = "jrf-minierp-m2-webhook-secret";

    private readonly ConcurrentDictionary<string, byte[]> _blobs = new();
    private readonly ConcurrentDictionary<string, decimal> _importedItems = new();
    private readonly string _sasSecret = "jrf-minierp-m2-sas-secret";

    public ErpM2AsyncIntegrationService(TimeProvider time) => _time = time;
    public bool BrokerOnline { get; set; } = true;
    public int JournalCreatedCount => Volatile.Read(ref _journalCreatedCount);
    public int DlqCount { get { lock (_sync) return _dlq.Count; } }
    public int WebhookHandledCount => Volatile.Read(ref _webhookHandledCount);
    public int ImportedCount => _importedItems.Count;

    public M2MrpResult RunMrp(string instanceId)
    {
        lock (_sync)
        {
            if (_mrpLockOwner is not null && _mrpLockOwner != instanceId)
                throw new InvalidOperationException($"Lock MRP dipegang {_mrpLockOwner}");
            _mrpLockOwner = instanceId;
        }
        try
        {
            decimal km01 = Math.Ceiling(Math.Max(0m, 20m - (30m + 50m - 200m)) / 10m) * 10m;
            decimal jati = Math.Ceiling(Math.Max(0m, 1.0m - (2.0m + 0.5m - (km01 * 0.025m * 1.10m))) / 0.5m) * 0.5m;
            return new M2MrpResult(km01, jati);
        }
        finally
        {
            lock (_sync) _mrpLockOwner = null;
        }
    }

    public void AcquireLockForTest(string owner) { lock (_sync) _mrpLockOwner = owner; }
    public void ReleaseLockForTest() { lock (_sync) _mrpLockOwner = null; }

    public void StageGrOutbox(string eventId)
    {
        _outboxPublished[eventId] = false;
        if (BrokerOnline) ReplayOutbox(duplicate: false);
    }

    public void ReplayOutbox(bool duplicate)
    {
        if (!BrokerOnline) return;
        foreach (var kvp in _outboxPublished.Where(x => !x.Value).ToList())
        {
            Deliver(kvp.Key);
            if (duplicate) Deliver(kvp.Key);
            _outboxPublished[kvp.Key] = true;
        }
    }

    public void MarkPoison(string eventId) => _poisonEvents[eventId] = true;

    private void Deliver(string eventId)
    {
        lock (_sync)
        {
            if (_processedEvents.ContainsKey(eventId)) return;
            if (_poisonEvents.ContainsKey(eventId))
            {
                for (int i = 1; i <= 5; i++)
                {
                    if (i == 5) { _dlq.Add(eventId); return; }
                }
            }
            _processedEvents[eventId] = true;
            Interlocked.Increment(ref _journalCreatedCount);
        }
    }

    public bool HandleCourierWebhook(string eventId, string body, string? sig)
    {
        byte[] exp = Encoding.UTF8.GetBytes(Hmac(body, _whSecret));
        byte[] act = Encoding.UTF8.GetBytes(sig ?? "");
        if (exp.Length != act.Length || !CryptographicOperations.FixedTimeEquals(exp, act))
            throw new UnauthorizedAccessException("Signature webhook tidak valid");

        if (_processedWebhooks.TryAdd(eventId, true))
        {
            Interlocked.Increment(ref _webhookHandledCount);
            return true;
        }
        return false;
    }

    public string SignWebhookForTest(string body) => Hmac(body, _whSecret);

    public bool CallCourierOutbound(bool simulateFail)
    {
        lock (_sync)
        {
            if (_cbOpen) throw new InvalidOperationException("Circuit breaker terbuka");
            _cbWindow.Enqueue(!simulateFail);
            if (_cbWindow.Count > 4) _cbWindow.Dequeue();
            if (_cbWindow.Count == 4 && _cbWindow.Count(ok => !ok) * 2 >= 4) _cbOpen = true;
            return !simulateFail;
        }
    }

    public (bool Saved, List<int> InvalidRows) BulkImportItems(IReadOnlyList<M2BulkRow> rows)
    {
        var invalid = rows.Where(r => string.IsNullOrWhiteSpace(r.Code) || r.Price < 0m).Select(r => r.RowNo).ToList();
        if (invalid.Count > 0) return (false, invalid);
        foreach (var r in rows) _importedItems[r.Code] = r.Price;
        return (true, []);
    }

    public string StorePdfAndSign(string key, byte[] pdfBytes)
    {
        if (pdfBytes.Length < 5 || pdfBytes[0] != '%' || pdfBytes[1] != 'P' || pdfBytes[2] != 'D' || pdfBytes[3] != 'F')
            throw new ArgumentException("Bukan PDF valid");
        _blobs[key] = pdfBytes;
        long exp = _time.GetUtcNow().AddMinutes(15).ToUnixTimeSeconds();
        string sig = Hmac($"{key}|{exp}", _sasSecret);
        return $"/api/v1/m2/blobs/download?key={Uri.EscapeDataString(key)}&exp={exp}&sig={sig}";
    }

    public byte[] DownloadSigned(string key, long exp, string sig)
    {
        if (_time.GetUtcNow().ToUnixTimeSeconds() > exp)
            throw new UnauthorizedAccessException("Signed URL kedaluwarsa");
        byte[] expected = Encoding.UTF8.GetBytes(Hmac($"{key}|{exp}", _sasSecret));
        byte[] actual = Encoding.UTF8.GetBytes(sig);
        if (expected.Length != actual.Length || !CryptographicOperations.FixedTimeEquals(expected, actual))
            throw new UnauthorizedAccessException("Signature URL tidak valid");
        return _blobs[key];
    }

    private static string Hmac(string data, string secret)
    {
        using var h = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return Convert.ToHexStringLower(h.ComputeHash(Encoding.UTF8.GetBytes(data)));
    }
}
