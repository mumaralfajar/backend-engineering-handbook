package com.example.belajar.cqrs;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

@Service
public class StatementCqrsService {
    private final Map<String, BigDecimal> writeBalances = new ConcurrentHashMap<>();
    private final Map<String, List<StatementView>> readStatements = new ConcurrentHashMap<>();
    private final ApplicationEventPublisher eventPublisher;

    public StatementCqrsService(ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
        writeBalances.put("9010000017", new BigDecimal("10000000"));
        readStatements.put("9010000017", new CopyOnWriteArrayList<>());
    }

    public enum MutationType {
        DEBIT,
        CREDIT
    }

    public record PostMutationCommand(String accountNumber, MutationType type, BigDecimal amount, String note) {
    }

    public record AccountMutationEvent(
            String eventId,
            String accountNumber,
            MutationType type,
            BigDecimal amount,
            BigDecimal balanceAfter,
            String note,
            Instant occurredAt
    ) {
    }

    public record StatementView(
            String eventId,
            MutationType type,
            BigDecimal amount,
            BigDecimal balanceAfter,
            String note,
            Instant occurredAt
    ) {
    }

    public String handleCommand(PostMutationCommand cmd) {
        if (cmd.amount() == null || cmd.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal mutasi harus positif");
        }
        BigDecimal current = writeBalances.get(cmd.accountNumber());
        if (current == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + cmd.accountNumber());
        }
        BigDecimal updated = cmd.type() == MutationType.DEBIT
                ? debit(current, cmd.amount())
                : current.add(cmd.amount());
        writeBalances.put(cmd.accountNumber(), updated);

        String eventId = UUID.randomUUID().toString();
        eventPublisher.publishEvent(new AccountMutationEvent(
                eventId, cmd.accountNumber(), cmd.type(), cmd.amount(), updated, cmd.note(), Instant.now()
        ));
        return eventId;
    }

    private BigDecimal debit(BigDecimal current, BigDecimal amount) {
        if (current.compareTo(amount) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
        }
        return current.subtract(amount);
    }

    @EventListener
    public void projectToReadModel(AccountMutationEvent event) {
        readStatements
                .computeIfAbsent(event.accountNumber(), k -> new CopyOnWriteArrayList<>())
                .add(new StatementView(
                        event.eventId(),
                        event.type(),
                        event.amount(),
                        event.balanceAfter(),
                        event.note(),
                        event.occurredAt()
                ));
    }

    public List<StatementView> queryStatements(String accountNumber) {
        return List.copyOf(readStatements.getOrDefault(accountNumber, List.of()));
    }
}
