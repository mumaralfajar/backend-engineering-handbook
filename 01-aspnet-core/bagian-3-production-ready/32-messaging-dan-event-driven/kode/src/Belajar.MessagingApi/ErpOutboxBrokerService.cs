using System.Collections.Concurrent;

namespace Belajar.MessagingApi;

public sealed record OutboxMessage(string EventId, string GrNumber, decimal Value, bool Published);

/// <summary>
/// Offline in-memory simulator untuk unit/E2E test tanpa broker RabbitMQ.
/// Untuk integrasi RabbitMQ nyata, gunakan <see cref="RabbitMqOutboxRelay"/>.
/// </summary>
public sealed class ErpOutboxBrokerService
{
    private readonly ConcurrentDictionary<string, OutboxMessage> _outbox = new();
    private readonly ConcurrentDictionary<string, bool> _processedEvents = new();
    private readonly ConcurrentDictionary<string, bool> _poisonEvents = new();
    private readonly List<OutboxMessage> _journals = [];
    private readonly List<OutboxMessage> _dlq = [];
    private readonly object _sync = new();

    public bool BrokerOnline { get; set; } = true;

    public OutboxMessage PostGoodsReceiptWithOutbox(string eventId, string grNumber, decimal value)
    {
        var msg = new OutboxMessage(eventId, grNumber, value, false);
        _outbox[eventId] = msg;
        if (BrokerOnline)
        {
            DispatchPending(simulateDuplicate: false);
        }
        return _outbox[eventId];
    }

    public int DispatchPending(bool simulateDuplicate)
    {
        if (!BrokerOnline) return 0;

        int dispatched = 0;
        foreach (var kvp in _outbox)
        {
            OutboxMessage msg = kvp.Value;
            if (msg.Published) continue;

            ConsumeIdempotent(msg);
            if (simulateDuplicate) ConsumeIdempotent(msg);

            _outbox[msg.EventId] = msg with { Published = true };
            dispatched++;
        }
        return dispatched;
    }

    private void ConsumeIdempotent(OutboxMessage msg)
    {
        lock (_sync)
        {
            if (_processedEvents.ContainsKey(msg.EventId)) return;

            if (_poisonEvents.ContainsKey(msg.EventId))
            {
                for (int attempt = 1; attempt <= 5; attempt++)
                {
                    if (attempt == 5)
                    {
                        _dlq.Add(msg);
                        return;
                    }
                }
            }

            _processedEvents[msg.EventId] = true;
            _journals.Add(msg);
        }
    }

    public void MarkPoison(string eventId) => _poisonEvents[eventId] = true;
    public int JournalCount { get { lock (_sync) return _journals.Count; } }
    public int DlqCount { get { lock (_sync) return _dlq.Count; } }
}
