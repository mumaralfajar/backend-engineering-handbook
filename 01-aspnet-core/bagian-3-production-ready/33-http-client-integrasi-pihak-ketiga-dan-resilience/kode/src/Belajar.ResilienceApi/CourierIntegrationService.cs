using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Belajar.ResilienceApi;

public sealed record DispatchResult(string DeliveryOrderNo, string Status, int AttemptsUsed);

public sealed class CourierIntegrationService
{
    private readonly string _webhookSecret = "jrf-courier-webhook-secret-key";
    private readonly ConcurrentDictionary<string, bool> _processedWebhooks = new();
    private readonly ConcurrentDictionary<string, string> _doStatuses = new();
    private readonly Queue<bool> _window = new();
    private readonly object _cbLock = new();
    private bool _circuitOpen;
    private int _webhookProcessCount;

    public int WebhookProcessCount => Volatile.Read(ref _webhookProcessCount);

    public DispatchResult DispatchToCourier(string doNo, int transientFailuresBeforeSuccess, bool alwaysFail = false)
    {
        lock (_cbLock)
        {
            if (_circuitOpen)
                throw new InvalidOperationException("Circuit breaker ekspedisi terbuka");
        }

        int attempts = 0;
        for (int i = 1; i <= 3; i++)
        {
            attempts = i;
            if (!alwaysFail && i > transientFailuresBeforeSuccess)
            {
                RecordOutcome(true);
                _doStatuses[doNo] = "DISPATCHED";
                return new DispatchResult(doNo, "DISPATCHED", attempts);
            }
        }

        RecordOutcome(false);
        return new DispatchResult(doNo, "FAILED", attempts);
    }

    public bool ProcessWebhook(string eventId, string doNo, string status, string rawBody, string? signatureHex)
    {
        if (!VerifySignature(rawBody, signatureHex))
            throw new UnauthorizedAccessException("Signature webhook tidak valid");

        if (_processedWebhooks.TryAdd(eventId, true))
        {
            _doStatuses[doNo] = status;
            Interlocked.Increment(ref _webhookProcessCount);
            return true;
        }
        return false;
    }

    public string? GetDoStatus(string doNo) => _doStatuses.TryGetValue(doNo, out var st) ? st : null;

    public string SignForTest(string body)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_webhookSecret));
        return Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(body)));
    }

    private bool VerifySignature(string body, string? providedHex)
    {
        if (string.IsNullOrWhiteSpace(providedHex)) return false;
        byte[] expected = Encoding.UTF8.GetBytes(SignForTest(body));
        byte[] actual = Encoding.UTF8.GetBytes(providedHex);
        return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
    }

    private void RecordOutcome(bool success)
    {
        lock (_cbLock)
        {
            _window.Enqueue(success);
            if (_window.Count > 4) _window.Dequeue();
            if (_window.Count == 4 && _window.Count(ok => !ok) * 2 >= 4)
                _circuitOpen = true;
        }
    }
}
