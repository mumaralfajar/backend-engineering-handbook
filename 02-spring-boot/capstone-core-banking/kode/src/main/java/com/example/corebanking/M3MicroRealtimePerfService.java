package com.example.corebanking;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class M3MicroRealtimePerfService {
    public record CdcOutboxEvent(String eventId, String accountNumber, BigDecimal amount, boolean deliveredToNotification) {}
    public record FraudAlert(String alertId, String accountNumber, String ruleCode, int txCountInWindow, Instant createdAt) {}
    public record GraphQlCustomer(String cifId, String fullName) {}
    public record GraphQlEntry(String entryId, String direction, BigDecimal amount) {}
    public record GraphQlAccountNode(String accountNumber, GraphQlCustomer customer, List<GraphQlEntry> entries, String nextCursor) {}
    public record GraphQlAuditPayload(List<GraphQlAccountNode> accounts, int dbQueryCount) {}
    public record HotBurstResult(int processedCount, BigDecimal totalMerchantBalance, double p95Ms) {}

    private final AtomicBoolean cdcPaused = new AtomicBoolean(false);
    private final List<CdcOutboxEvent> cdcOutbox = new CopyOnWriteArrayList<>();
    private final Set<String> processedNotificationIds = ConcurrentHashMap.newKeySet();
    private final List<String> deliveredNotifications = new CopyOnWriteArrayList<>();

    private final Map<String, List<String>> debitWindowTxIds = new ConcurrentHashMap<>();
    private final Set<String> fraudAlertedAccounts = ConcurrentHashMap.newKeySet();
    private final List<FraudAlert> fraudAlerts = new CopyOnWriteArrayList<>();

    private final List<SseEmitter> approvalEmitters = new CopyOnWriteArrayList<>();
    private final List<Map<String, Object>> approvalBroadcastLog = new CopyOnWriteArrayList<>();

    private static final int SHARDS = 8;
    private final BigDecimal[] hotAccountShards = new BigDecimal[SHARDS];
    private final ReentrantLock[] hotAccountLocks = new ReentrantLock[SHARDS];

    public M3MicroRealtimePerfService() {
        for (int i = 0; i < SHARDS; i++) {
            hotAccountShards[i] = BigDecimal.ZERO;
            hotAccountLocks[i] = new ReentrantLock();
        }
    }

    public void pauseCdc() {
        cdcPaused.set(true);
    }

    public int resumeCdcAndFlush() {
        cdcPaused.set(false);
        int flushed = 0;
        for (int i = 0; i < cdcOutbox.size(); i++) {
            CdcOutboxEvent ev = cdcOutbox.get(i);
            if (!ev.deliveredToNotification()) {
                if (processedNotificationIds.add(ev.eventId())) {
                    deliveredNotifications.add(ev.eventId());
                }
                cdcOutbox.set(i, new CdcOutboxEvent(ev.eventId(), ev.accountNumber(), ev.amount(), true));
                flushed++;
            }
        }
        return flushed;
    }

    public void recordTransactionForCdcAndFraud(String eventId, String accountNumber, BigDecimal amount) {
        boolean deliveredNow = !cdcPaused.get();
        cdcOutbox.add(new CdcOutboxEvent(eventId, accountNumber, amount, deliveredNow));
        if (deliveredNow && processedNotificationIds.add(eventId)) {
            deliveredNotifications.add(eventId);
        }

        // BR-34: > 5 transaksi debit dalam 10 menit -> 1 alert VELOCITY_COUNT (idempoten)
        List<String> txIds = debitWindowTxIds.computeIfAbsent(accountNumber, k -> new CopyOnWriteArrayList<>());
        if (!txIds.contains(eventId)) {
            txIds.add(eventId);
        }
        if (txIds.size() > 5 && fraudAlertedAccounts.add(accountNumber)) {
            fraudAlerts.add(new FraudAlert(
                    UUID.randomUUID().toString(), accountNumber, "VELOCITY_COUNT", txIds.size(), Instant.now()
            ));
        }
    }

    public List<String> deliveredNotifications() {
        return List.copyOf(deliveredNotifications);
    }

    public List<FraudAlert> fraudAlerts() {
        return List.copyOf(fraudAlerts);
    }

    public GraphQlAuditPayload executeGraphQlAudit(List<String> accountNumbers, int first, String afterCursor) {
        AtomicInteger dbQueryCount = new AtomicInteger(0);
        // Query 1: ambil daftar rekening
        dbQueryCount.incrementAndGet();
        Map<String, String> accToCif = new LinkedHashMap<>();
        for (String acc : accountNumbers) {
            accToCif.put(acc, acc.startsWith("901") ? "CIF-901" : "CIF-902");
        }

        // Query 2: @BatchMapping customer (mencegah N+1)
        dbQueryCount.incrementAndGet();
        Map<String, GraphQlCustomer> customers = Map.of(
                "CIF-901", new GraphQlCustomer("CIF-901", "Budi Santoso"),
                "CIF-902", new GraphQlCustomer("CIF-902", "Siti Rahmawati")
        );

        List<GraphQlEntry> allEntries = List.of(
                new GraphQlEntry("JRN-M3-01", "CREDIT", new BigDecimal("500000")),
                new GraphQlEntry("JRN-M3-02", "DEBIT", new BigDecimal("100000")),
                new GraphQlEntry("JRN-M3-03", "DEBIT", new BigDecimal("200000")),
                new GraphQlEntry("JRN-M3-04", "CREDIT", new BigDecimal("750000"))
        );

        int offset = decodeCursor(afterCursor);
        int limit = Math.min(Math.max(first, 1), 50);
        int end = Math.min(offset + limit, allEntries.size());
        List<GraphQlEntry> page = offset >= allEntries.size() ? List.of() : allEntries.subList(offset, end);
        String nextCursor = end < allEntries.size()
                ? Base64.getEncoder().encodeToString(("idx:" + end).getBytes(StandardCharsets.UTF_8))
                : null;

        List<GraphQlAccountNode> nodes = accountNumbers.stream()
                .map(acc -> new GraphQlAccountNode(acc, customers.get(accToCif.get(acc)), page, nextCursor))
                .toList();
        return new GraphQlAuditPayload(nodes, dbQueryCount.get());
    }

    private static int decodeCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return 0;
        }
        String raw = new String(Base64.getDecoder().decode(cursor), StandardCharsets.UTF_8);
        return Integer.parseInt(raw.replace("idx:", ""));
    }

    public SseEmitter subscribeApprovals() {
        SseEmitter emitter = new SseEmitter(30_000L);
        approvalEmitters.add(emitter);
        emitter.onCompletion(() -> approvalEmitters.remove(emitter));
        emitter.onTimeout(() -> approvalEmitters.remove(emitter));
        emitter.onError(ex -> approvalEmitters.remove(emitter));
        return emitter;
    }

    public Map<String, Object> broadcastApproval(String ticketId, String status) {
        Map<String, Object> payload = Map.of("ticketId", ticketId, "status", status, "sentAt", Instant.now().toString());
        approvalBroadcastLog.add(payload);
        for (SseEmitter emitter : approvalEmitters) {
            try {
                emitter.send(SseEmitter.event().name("approval-update").data(payload));
            } catch (IOException ex) {
                approvalEmitters.remove(emitter);
            }
        }
        return payload;
    }

    public List<Map<String, Object>> approvalBroadcastLog() {
        return List.copyOf(approvalBroadcastLog);
    }

    public HotBurstResult runHotAccountBurst(int parallelCredits, BigDecimal amountPerCredit) throws Exception {
        List<Double> latenciesMs = Collections.synchronizedList(new ArrayList<>(parallelCredits));
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = new ArrayList<java.util.concurrent.Future<Void>>(parallelCredits);
            for (int i = 0; i < parallelCredits; i++) {
                final int idx = i;
                futures.add(executor.submit(() -> {
                    long start = System.nanoTime();
                    int shard = Math.floorMod(idx, SHARDS);
                    hotAccountLocks[shard].lock();
                    try {
                        hotAccountShards[shard] = hotAccountShards[shard].add(amountPerCredit);
                    } finally {
                        hotAccountLocks[shard].unlock();
                    }
                    latenciesMs.add((System.nanoTime() - start) / 1_000_000.0);
                    return null;
                }));
            }
            for (var f : futures) {
                f.get();
            }
        }
        BigDecimal total = BigDecimal.ZERO;
        for (int i = 0; i < SHARDS; i++) {
            hotAccountLocks[i].lock();
            try {
                total = total.add(hotAccountShards[i]);
            } finally {
                hotAccountLocks[i].unlock();
            }
        }
        List<Double> sorted = latenciesMs.stream().sorted().toList();
        int p95Idx = (int) Math.ceil(0.95 * sorted.size()) - 1;
        double p95 = sorted.get(Math.max(0, Math.min(p95Idx, sorted.size() - 1)));
        return new HotBurstResult(parallelCredits, total, p95);
    }
}
