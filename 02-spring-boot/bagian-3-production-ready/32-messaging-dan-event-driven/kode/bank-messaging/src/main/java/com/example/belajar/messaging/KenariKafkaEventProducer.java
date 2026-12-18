package com.example.belajar.messaging;

import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.header.internals.RecordHeader;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutionException;

@Service
public class KenariKafkaEventProducer {
    public static final String HEADER_EVENT_ID = "X-Event-Id";

    private final KafkaTemplate<String, String> kafkaTemplate;

    public KenariKafkaEventProducer(KafkaTemplate<String, String> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    public void publish(KenariOutboxMessagingService.OutboxEvent event) {
        ProducerRecord<String, String> record = new ProducerRecord<>(
                event.topic(),
                event.partitionKey(),
                event.payload()
        );
        record.headers().add(new RecordHeader(HEADER_EVENT_ID, event.eventId().getBytes(StandardCharsets.UTF_8)));
        try {
            kafkaTemplate.send(record).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted saat mengirim event Kafka", ex);
        } catch (ExecutionException ex) {
            throw new IllegalStateException("Gagal mengirim event Kafka", ex.getCause());
        }
    }
}
