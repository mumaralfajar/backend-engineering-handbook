package com.example.belajar.messaging;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.test.annotation.DirtiesContext;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

@SpringBootTest(properties = {
        "kenari.kafka.enabled=true",
        "spring.kafka.bootstrap-servers=${spring.embedded.kafka.brokers}",
        "spring.kafka.consumer.auto-offset-reset=earliest"
})
@EmbeddedKafka(partitions = 3, topics = {KenariOutboxMessagingService.TOPIC_TX_POSTED})
@DirtiesContext
class BankKafkaIntegrationTests {

    @Autowired
    private KenariKafkaEventProducer producer;

    @Autowired
    private KenariOutboxMessagingService messaging;

    @BeforeEach
    void reset() {
        messaging.resetForTest();
    }

    @Test
    void embeddedKafkaMendeliverEventIdempotenDanMeneruskanPoisonKeDlt() throws Exception {
        var valid = new KenariOutboxMessagingService.OutboxEvent(
                "ev-kafka-001",
                KenariOutboxMessagingService.TOPIC_TX_POSTED,
                "9010000017",
                "DEPOSIT:500000",
                true
        );
        producer.publish(valid);
        producer.publish(valid);

        awaitCondition(Duration.ofSeconds(10), () -> messaging.getProcessedCount() == 1);
        // Beri jeda singkat untuk memastikan duplikat sudah dikonsumsi tanpa menambah side-effect.
        Thread.sleep(200);
        assertEquals(1, messaging.getDeliveredSideEffects());
        assertEquals(1, messaging.getProcessedCount());

        messaging.markPoisonForTest("ev-kafka-poison");
        var poison = new KenariOutboxMessagingService.OutboxEvent(
                "ev-kafka-poison",
                KenariOutboxMessagingService.TOPIC_TX_POSTED,
                "9020000015",
                "BROKEN",
                true
        );
        producer.publish(poison);

        awaitCondition(Duration.ofSeconds(10), () -> messaging.getDlt().size() == 1);
        assertEquals("ev-kafka-poison", messaging.getDlt().getFirst().eventId());
        assertEquals(1, messaging.getDeliveredSideEffects());
    }

    private static void awaitCondition(Duration timeout, java.util.function.BooleanSupplier condition) throws InterruptedException {
        long deadline = System.nanoTime() + timeout.toNanos();
        while (System.nanoTime() < deadline) {
            if (condition.getAsBoolean()) {
                return;
            }
            Thread.sleep(50);
        }
        fail("Timeout menunggu kondisi EmbeddedKafka terpenuhi dalam " + timeout.toSeconds() + "s");
    }
}
