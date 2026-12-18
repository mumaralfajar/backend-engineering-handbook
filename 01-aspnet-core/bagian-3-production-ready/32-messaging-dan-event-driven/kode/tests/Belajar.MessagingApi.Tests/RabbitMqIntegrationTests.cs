using Xunit;

namespace Belajar.MessagingApi.Tests;

public sealed class RabbitMqIntegrationTests
{
    [Fact]
    public async Task PublishDuplikatDidupesDanPoisonMasukDlqViaRabbitMq()
    {
        string? amqpUrl = Environment.GetEnvironmentVariable("RABBITMQ_URL");
        bool requireBroker = string.Equals(
            Environment.GetEnvironmentVariable("CI_REQUIRE_RABBITMQ"),
            "true",
            StringComparison.OrdinalIgnoreCase);

        if (string.IsNullOrWhiteSpace(amqpUrl))
        {
            if (requireBroker)
            {
                Assert.Fail("CI_REQUIRE_RABBITMQ=true tetapi RABBITMQ_URL kosong.");
            }
            return;
        }

        await using RabbitMqOutboxRelay relay = await RabbitMqOutboxRelay.ConnectAsync(amqpUrl);
        await relay.EnsureTopologyAsync(purgeForTest: true);

        var processed = new HashSet<string>(StringComparer.Ordinal);
        var poison = new HashSet<string>(StringComparer.Ordinal) { "ev-rmq-poison" };

        var validMsg = new OutboxMessage("ev-rmq-001", "GR/JRF/2026/06/00101", 12_500_000m, true);
        await relay.PublishAsync(validMsg);
        await relay.PublishAsync(validMsg);

        RabbitMqConsumeOutcome first = await WaitForNonEmptyAsync(() => relay.ConsumeNextAsync(processed, poison));
        RabbitMqConsumeOutcome second = await WaitForNonEmptyAsync(() => relay.ConsumeNextAsync(processed, poison));

        Assert.Equal(RabbitMqConsumeOutcome.Processed, first);
        Assert.Equal(RabbitMqConsumeOutcome.DuplicateSkipped, second);
        Assert.Single(processed);

        var poisonMsg = new OutboxMessage("ev-rmq-poison", "GR/JRF/2026/06/00102", 50_000m, true);
        await relay.PublishAsync(poisonMsg);

        RabbitMqConsumeOutcome poisonOutcome = await WaitForNonEmptyAsync(() => relay.ConsumeNextAsync(processed, poison));
        Assert.Equal(RabbitMqConsumeOutcome.DeadLettered, poisonOutcome);

        OutboxMessage? dlqMsg = null;
        for (int i = 0; i < 20 && dlqMsg is null; i++)
        {
            dlqMsg = await relay.TryPopDlqAsync();
            if (dlqMsg is null) await Task.Delay(50);
        }

        Assert.NotNull(dlqMsg);
        Assert.Equal("ev-rmq-poison", dlqMsg.EventId);
    }

    private static async Task<RabbitMqConsumeOutcome> WaitForNonEmptyAsync(Func<Task<RabbitMqConsumeOutcome>> poll)
    {
        for (int i = 0; i < 30; i++)
        {
            RabbitMqConsumeOutcome outcome = await poll();
            if (outcome != RabbitMqConsumeOutcome.Empty)
            {
                return outcome;
            }
            await Task.Delay(50);
        }
        return RabbitMqConsumeOutcome.Empty;
    }
}
