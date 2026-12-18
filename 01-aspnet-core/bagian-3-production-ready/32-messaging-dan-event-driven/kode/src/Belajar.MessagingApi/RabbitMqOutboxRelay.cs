using System.Text;
using System.Text.Json;
using RabbitMQ.Client;

namespace Belajar.MessagingApi;

public enum RabbitMqConsumeOutcome
{
    Empty,
    Processed,
    DuplicateSkipped,
    DeadLettered,
}

/// <summary>
/// Adapter RabbitMQ 7.x asinkron dengan topology DLX/DLQ dan idempotent consumer.
/// </summary>
public sealed class RabbitMqOutboxRelay : IAsyncDisposable
{
    public const string EventsExchange = "erp.events";
    public const string DeadLetterExchange = "erp.dlx";
    public const string MainQueue = "erp.gr.journal";
    public const string DeadLetterQueue = "erp.gr.journal.dlq";
    public const string RoutingKey = "gr.posted";
    public const string DeadLetterRoutingKey = "gr.dead";

    private readonly IConnection _connection;
    private readonly IChannel _channel;

    private RabbitMqOutboxRelay(IConnection connection, IChannel channel)
    {
        _connection = connection;
        _channel = channel;
    }

    public static async Task<RabbitMqOutboxRelay> ConnectAsync(string amqpUrl, CancellationToken ct = default)
    {
        var factory = new ConnectionFactory { Uri = new Uri(amqpUrl) };
        IConnection connection = await factory.CreateConnectionAsync(ct);
        IChannel channel = await connection.CreateChannelAsync(cancellationToken: ct);
        return new RabbitMqOutboxRelay(connection, channel);
    }

    public async Task EnsureTopologyAsync(bool purgeForTest = false, CancellationToken ct = default)
    {
        await _channel.ExchangeDeclareAsync(EventsExchange, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: ct);
        await _channel.ExchangeDeclareAsync(DeadLetterExchange, ExchangeType.Direct, durable: true, autoDelete: false, cancellationToken: ct);

        await _channel.QueueDeclareAsync(DeadLetterQueue, durable: true, exclusive: false, autoDelete: false, cancellationToken: ct);
        await _channel.QueueBindAsync(DeadLetterQueue, DeadLetterExchange, DeadLetterRoutingKey, cancellationToken: ct);

        var args = new Dictionary<string, object?>
        {
            ["x-dead-letter-exchange"] = DeadLetterExchange,
            ["x-dead-letter-routing-key"] = DeadLetterRoutingKey,
        };
        await _channel.QueueDeclareAsync(MainQueue, durable: true, exclusive: false, autoDelete: false, arguments: args, cancellationToken: ct);
        await _channel.QueueBindAsync(MainQueue, EventsExchange, RoutingKey, cancellationToken: ct);

        if (purgeForTest)
        {
            await _channel.QueuePurgeAsync(MainQueue, ct);
            await _channel.QueuePurgeAsync(DeadLetterQueue, ct);
        }
    }

    public async Task PublishAsync(OutboxMessage msg, CancellationToken ct = default)
    {
        byte[] body = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(msg));
        var props = new BasicProperties
        {
            MessageId = msg.EventId,
            ContentType = "application/json",
            DeliveryMode = DeliveryModes.Persistent,
        };
        await _channel.BasicPublishAsync(
            exchange: EventsExchange,
            routingKey: RoutingKey,
            mandatory: false,
            basicProperties: props,
            body: body,
            cancellationToken: ct);
    }

    public async Task<RabbitMqConsumeOutcome> ConsumeNextAsync(
        ISet<string> processedIds,
        ISet<string> poisonIds,
        CancellationToken ct = default)
    {
        BasicGetResult? result = await _channel.BasicGetAsync(MainQueue, autoAck: false, cancellationToken: ct);
        if (result is null)
        {
            return RabbitMqConsumeOutcome.Empty;
        }

        OutboxMessage? msg = JsonSerializer.Deserialize<OutboxMessage>(result.Body.Span);
        string eventId = msg?.EventId ?? result.BasicProperties.MessageId ?? string.Empty;

        if (poisonIds.Contains(eventId))
        {
            await _channel.BasicNackAsync(result.DeliveryTag, multiple: false, requeue: false, cancellationToken: ct);
            return RabbitMqConsumeOutcome.DeadLettered;
        }

        if (!processedIds.Add(eventId))
        {
            await _channel.BasicAckAsync(result.DeliveryTag, multiple: false, cancellationToken: ct);
            return RabbitMqConsumeOutcome.DuplicateSkipped;
        }

        await _channel.BasicAckAsync(result.DeliveryTag, multiple: false, cancellationToken: ct);
        return RabbitMqConsumeOutcome.Processed;
    }

    public async Task<OutboxMessage?> TryPopDlqAsync(CancellationToken ct = default)
    {
        BasicGetResult? result = await _channel.BasicGetAsync(DeadLetterQueue, autoAck: true, cancellationToken: ct);
        if (result is null)
        {
            return null;
        }

        return JsonSerializer.Deserialize<OutboxMessage>(result.Body.Span);
    }

    public async ValueTask DisposeAsync()
    {
        await _channel.DisposeAsync();
        await _connection.DisposeAsync();
    }
}
