package com.example.belajar.messaging;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

@Component
public class KenariKafkaEventConsumer {
    private final KenariOutboxMessagingService messagingService;

    public KenariKafkaEventConsumer(KenariOutboxMessagingService messagingService) {
        this.messagingService = messagingService;
    }

    @KafkaListener(
            topics = KenariOutboxMessagingService.TOPIC_TX_POSTED,
            groupId = "kenari-audit-group",
            autoStartup = "${kenari.kafka.enabled:false}"
    )
    public void onMessage(
            @Payload String payload,
            @Header(name = "kafka_receivedMessageKey", required = false) String partitionKey,
            @Header(name = KenariKafkaEventProducer.HEADER_EVENT_ID, required = false) byte[] eventIdBytes
    ) {
        String eventId = eventIdBytes != null
                ? new String(eventIdBytes, StandardCharsets.UTF_8)
                : "unknown";
        String key = partitionKey != null ? partitionKey : "";
        var event = new KenariOutboxMessagingService.OutboxEvent(
                eventId,
                KenariOutboxMessagingService.TOPIC_TX_POSTED,
                key,
                payload,
                true
        );
        messagingService.deliverToConsumer(event);
    }
}
