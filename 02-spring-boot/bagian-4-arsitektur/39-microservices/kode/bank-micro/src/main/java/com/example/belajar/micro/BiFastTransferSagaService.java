package com.example.belajar.micro;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Service;

@Service
public class BiFastTransferSagaService {
    private final Map<String, BigDecimal> availableBalances = new ConcurrentHashMap<>();
    private final Map<String, BigDecimal> heldBalances = new ConcurrentHashMap<>();
    private final List<OutboxEvent> outboxEvents = new CopyOnWriteArrayList<>();

    public BiFastTransferSagaService() {
        availableBalances.put("9010000017", new BigDecimal("10000000"));
        heldBalances.put("9010000017", BigDecimal.ZERO);
    }

    public enum SagaStatus {
        COMPLETED,
        COMPENSATED
    }

    public record SagaCommand(String accountNumber, String targetBankCode, BigDecimal amount, boolean simulateGatewayFailure, String traceId) {
    }

    public record OutboxEvent(String eventId, String topic, String key, String payload, String traceId, Instant createdAt) {
    }

    public record SagaResult(String sagaId, SagaStatus status, List<String> steps, BigDecimal availableBalance, String traceId) {
    }

    public SagaResult executeBiFastSaga(SagaCommand cmd) {
        if (cmd.amount() == null || cmd.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal transfer harus positif");
        }
        String traceId = (cmd.traceId() == null || cmd.traceId().isBlank())
                ? UUID.randomUUID().toString()
                : cmd.traceId();
        BigDecimal current = availableBalances.get(cmd.accountNumber());
        if (current == null || current.compareTo(cmd.amount()) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
        }

        // Langkah 1: Reserve balance
        availableBalances.put(cmd.accountNumber(), current.subtract(cmd.amount()));
        heldBalances.put(cmd.accountNumber(), heldBalances.getOrDefault(cmd.accountNumber(), BigDecimal.ZERO).add(cmd.amount()));

        String sagaId = UUID.randomUUID().toString();
        if (cmd.simulateGatewayFailure()) {
            // Kompensasi: Release hold agar saldo kembali utuh
            heldBalances.put(cmd.accountNumber(), heldBalances.get(cmd.accountNumber()).subtract(cmd.amount()));
            availableBalances.put(cmd.accountNumber(), availableBalances.get(cmd.accountNumber()).add(cmd.amount()));
            return new SagaResult(
                    sagaId,
                    SagaStatus.COMPENSATED,
                    List.of("RESERVE_BALANCE", "SEND_BIFAST_FAILED", "RELEASE_HOLD"),
                    availableBalances.get(cmd.accountNumber()),
                    traceId
            );
        }

        // Langkah 3: Confirm posting & tulis Outbox untuk notification-service
        heldBalances.put(cmd.accountNumber(), heldBalances.get(cmd.accountNumber()).subtract(cmd.amount()));
        outboxEvents.add(new OutboxEvent(
                UUID.randomUUID().toString(),
                "corebanking.transaction.posted.v1",
                cmd.accountNumber(),
                "BIFAST_SUCCESS:" + cmd.targetBankCode() + ":" + cmd.amount(),
                traceId,
                Instant.now()
        ));
        return new SagaResult(
                sagaId,
                SagaStatus.COMPLETED,
                List.of("RESERVE_BALANCE", "SEND_BIFAST", "CONFIRM_POSTING"),
                availableBalances.get(cmd.accountNumber()),
                traceId
        );
    }

    public List<OutboxEvent> outboxEvents() {
        return List.copyOf(outboxEvents);
    }
}
