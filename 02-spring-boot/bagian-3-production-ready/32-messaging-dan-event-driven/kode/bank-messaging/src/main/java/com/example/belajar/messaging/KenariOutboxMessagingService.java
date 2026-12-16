package com.example.belajar.messaging;

import org.springframework.stereotype.Service;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class KenariOutboxMessagingService {
    public static final String TOPIC_TX_POSTED = "corebanking.transaction.posted.v1";

    public record OutboxEvent(String eventId, String topic, String partitionKey, String payload, boolean published) {}

    private final Map<String, OutboxEvent> outbox = new ConcurrentHashMap<>();
    private final Set<String> processedEvents = ConcurrentHashMap.newKeySet();
    private final Set<String> poisonEvents = ConcurrentHashMap.newKeySet();
    private final List<OutboxEvent> dlt = Collections.synchronizedList(new ArrayList<>());
    private final AtomicInteger deliveredSideEffects = new AtomicInteger();

    public OutboxEvent stageTransactionEvent(String eventId, String accountNumber, String payload) {
        OutboxEvent ev = new OutboxEvent(eventId, TOPIC_TX_POSTED, accountNumber, payload, false);
        outbox.put(eventId, ev);
        return ev;
    }

    public int dispatchOutbox(boolean simulateDuplicateDelivery) {
        int dispatched = 0;
        for (Map.Entry<String, OutboxEvent> entry : outbox.entrySet()) {
            OutboxEvent ev = entry.getValue();
            if (!ev.published()) {
                deliverToConsumer(ev);
                if (simulateDuplicateDelivery) {
                    deliverToConsumer(ev);
                }
                outbox.put(ev.eventId(), new OutboxEvent(ev.eventId(), ev.topic(), ev.partitionKey(), ev.payload(), true));
                dispatched++;
            }
        }
        return dispatched;
    }

    public boolean deliverToConsumer(OutboxEvent ev) {
        if (processedEvents.contains(ev.eventId())) {
            return false;
        }
        if (poisonEvents.contains(ev.eventId())) {
            for (int attempt = 1; attempt <= 3; attempt++) {
                if (!poisonEvents.contains(ev.eventId())) {
                    break;
                }
                if (attempt == 3) {
                    dlt.add(ev);
                    return false;
                }
            }
        }
        processedEvents.add(ev.eventId());
        deliveredSideEffects.incrementAndGet();
        return true;
    }

    public void markPoisonForTest(String eventId) {
        poisonEvents.add(eventId);
    }

    public int getDeliveredSideEffects() {
        return deliveredSideEffects.get();
    }

    public int getProcessedCount() {
        return processedEvents.size();
    }

    public List<OutboxEvent> getDlt() {
        return List.copyOf(dlt);
    }

    public void resetForTest() {
        outbox.clear();
        processedEvents.clear();
        poisonEvents.clear();
        dlt.clear();
        deliveredSideEffects.set(0);
    }
}
