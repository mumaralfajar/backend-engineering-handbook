package com.example.belajar.messaging;

import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class KenariMessagingController {
    private final KenariOutboxMessagingService messaging;

    public KenariMessagingController(KenariOutboxMessagingService messaging) {
        this.messaging = messaging;
    }

    public record PostEventRequest(String eventId, String accountNumber, String payload) {}

    @PostMapping("/transactions/post-event")
    public KenariOutboxMessagingService.OutboxEvent postEvent(@RequestBody PostEventRequest body) {
        return messaging.stageTransactionEvent(body.eventId(), body.accountNumber(), body.payload());
    }

    @PostMapping("/outbox/dispatch")
    public Map<String, Object> dispatch(@RequestParam(defaultValue = "false") boolean duplicate) {
        int count = messaging.dispatchOutbox(duplicate);
        return Map.of("dispatched", count);
    }

    @GetMapping("/messaging/stats")
    public Map<String, Object> stats() {
        return Map.of(
                "deliveredSideEffects", messaging.getDeliveredSideEffects(),
                "processedCount", messaging.getProcessedCount(),
                "dltCount", messaging.getDlt().size()
        );
    }
}
