package com.example.belajar.jobs;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class KenariEodJobService {
    public record EodRunResult(LocalDate processedDate, LocalDate nextBusinessDate, int accruedCount, int skippedCount, int dlqCount) {}
    public record DlqItem(String accountNumber, String reason, int attempts) {}

    private final Clock clock;
    private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>(Map.of(
            "9010000017", new BigDecimal("10000000.00"),
            "9020000015", new BigDecimal("25000000.00")
    ));
    private final Map<String, BigDecimal> accrualsByKey = new ConcurrentHashMap<>();
    private final List<DlqItem> dlq = Collections.synchronizedList(new ArrayList<>());
    private final Set<String> failingAccounts = ConcurrentHashMap.newKeySet();

    private LocalDate businessDate = LocalDate.of(2026, 6, 15);
    private String lockOwner;
    private Instant lockUntil = Instant.EPOCH;

    @Autowired
    public KenariEodJobService() {
        this(Clock.systemUTC());
    }

    public KenariEodJobService(Clock clock) {
        this.clock = clock;
    }

    public synchronized boolean tryAcquireLock(String owner, Duration lease) {
        Instant now = Instant.now(clock);
        if (lockOwner != null && now.isBefore(lockUntil) && !lockOwner.equals(owner)) {
            return false;
        }
        lockOwner = owner;
        lockUntil = now.plus(lease);
        return true;
    }

    public synchronized void releaseLock(String owner) {
        if (owner.equals(lockOwner)) {
            lockOwner = null;
            lockUntil = Instant.EPOCH;
        }
    }

    public synchronized EodRunResult runEod(String workerId, boolean rollDate) {
        if (!tryAcquireLock(workerId, Duration.ofMinutes(5))) {
            throw new IllegalStateException("Lock EOD sedang dipegang oleh worker lain: " + lockOwner);
        }
        try {
            int accrued = 0;
            int skipped = 0;
            for (Map.Entry<String, BigDecimal> entry : balances.entrySet()) {
                String acc = entry.getKey();
                if (failingAccounts.contains(acc)) {
                    processWithRetryToDlq(acc, 3);
                    continue;
                }
                String uniqueKey = acc + ":" + businessDate;
                if (accrualsByKey.containsKey(uniqueKey)) {
                    skipped++;
                    continue;
                }
                BigDecimal dailyInterest = entry.getValue()
                        .multiply(new BigDecimal("0.03"))
                        .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
                accrualsByKey.put(uniqueKey, dailyInterest);
                accrued++;
            }
            LocalDate processed = businessDate;
            if (rollDate) {
                businessDate = businessDate.plusDays(1);
            }
            return new EodRunResult(processed, businessDate, accrued, skipped, dlq.size());
        } finally {
            releaseLock(workerId);
        }
    }

    private void processWithRetryToDlq(String acc, int maxAttempts) {
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            if (!failingAccounts.contains(acc)) {
                return;
            }
        }
        dlq.add(new DlqItem(acc, "Gagal akrual setelah " + maxAttempts + " percobaan", maxAttempts));
    }

    public synchronized LocalDate getBusinessDate() {
        return businessDate;
    }

    public int getAccrualCount() {
        return accrualsByKey.size();
    }

    public List<DlqItem> getDlq() {
        return List.copyOf(dlq);
    }

    public void markAccountFailingForTest(String accountNumber) {
        failingAccounts.add(accountNumber);
    }

    public synchronized void resetForTest() {
        accrualsByKey.clear();
        dlq.clear();
        failingAccounts.clear();
        businessDate = LocalDate.of(2026, 6, 15);
        lockOwner = null;
        lockUntil = Instant.EPOCH;
    }
}
