package com.example.corebanking;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class M2AsyncIntegrationService {
    public record EodSummary(LocalDate accruedDate, LocalDate nextBusinessDate, int accruedCount, int skippedCount) {}
    public record BiFastState(String endToEndId, String status, String escrowAccount, int inquiryAttempts) {}
    public record StatementDoc(String objectKey, String presignedUrl, byte[] pdfBytes) {}

    private Clock clock;
    private LocalDate businessDate = LocalDate.of(2026, 6, 15);
    private final Map<String, BigDecimal> accruals = new ConcurrentHashMap<>();

    private final Map<String, String> outbox = new ConcurrentHashMap<>();
    private final Set<String> processedEvents = ConcurrentHashMap.newKeySet();
    private final Set<String> poisonEvents = ConcurrentHashMap.newKeySet();
    private final List<String> dlt = Collections.synchronizedList(new ArrayList<>());
    private final AtomicInteger emailsSent = new AtomicInteger();

    private final Map<String, BiFastState> biFastTransfers = new ConcurrentHashMap<>();
    private final Deque<Boolean> biFastWindow = new ArrayDeque<>();
    private boolean biFastCircuitOpen = false;

    private final Map<String, byte[]> statementStore = new ConcurrentHashMap<>();
    private final String signSecret = "kenari-m2-statement-secret";

    @Autowired
    public M2AsyncIntegrationService() {
        this(Clock.systemUTC());
    }

    public M2AsyncIntegrationService(Clock clock) {
        this.clock = clock;
    }

    public synchronized EodSummary runEod(List<AccountEntity> accounts, boolean rollDate) {
        int accrued = 0;
        int skipped = 0;
        for (AccountEntity acc : accounts) {
            String key = acc.getAccountNo() + ":" + businessDate;
            if (accruals.containsKey(key)) {
                skipped++;
                continue;
            }
            BigDecimal interest = acc.getBalance()
                    .multiply(new BigDecimal("0.03"))
                    .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
            accruals.put(key, interest);
            accrued++;
        }
        LocalDate processed = businessDate;
        if (rollDate) {
            businessDate = businessDate.plusDays(1);
        }
        return new EodSummary(processed, businessDate, accrued, skipped);
    }

    public void stageAndDispatchOutbox(String eventId, String payload, boolean deliverTwice) {
        outbox.put(eventId, payload);
        deliverEvent(eventId);
        if (deliverTwice) {
            deliverEvent(eventId);
        }
    }

    private void deliverEvent(String eventId) {
        if (processedEvents.contains(eventId)) return;
        if (poisonEvents.contains(eventId)) {
            dlt.add(eventId);
            return;
        }
        processedEvents.add(eventId);
        emailsSent.incrementAndGet();
    }

    public synchronized BiFastState sendBiFast(String endToEndId, String mode) {
        if (biFastCircuitOpen) {
            throw new IllegalStateException("Circuit breaker BI-FAST terbuka");
        }
        if ("TIMEOUT".equals(mode)) {
            recordBiFast(false);
            BiFastState st = new BiFastState(endToEndId, "UNKNOWN", "2-3000", 0);
            biFastTransfers.put(endToEndId, st);
            return st;
        }
        recordBiFast(true);
        BiFastState st = new BiFastState(endToEndId, "SENT", "2-3000", 0);
        biFastTransfers.put(endToEndId, st);
        return st;
    }

    public synchronized BiFastState inquireBiFast(String endToEndId, String result) {
        BiFastState cur = biFastTransfers.get(endToEndId);
        int next = cur.inquiryAttempts() + 1;
        String status = ("SUCCESS".equals(result) || "FAILED".equals(result))
                ? result
                : (next >= 30 ? "INVESTIGATION" : "UNKNOWN");
        BiFastState updated = new BiFastState(endToEndId, status, cur.escrowAccount(), next);
        biFastTransfers.put(endToEndId, updated);
        return updated;
    }

    private void recordBiFast(boolean ok) {
        biFastWindow.addLast(ok);
        if (biFastWindow.size() > 4) biFastWindow.removeFirst();
        if (biFastWindow.size() == 4 && biFastWindow.stream().filter(x -> !x).count() * 2 >= 4) {
            biFastCircuitOpen = true;
        }
    }

    public StatementDoc generateStatement(String yyyy, String mm, String accountNumber, String customerName) {
        String key = "statements/" + yyyy + "/" + mm + "/" + accountNumber + ".pdf";
        byte[] pdf = ("%PDF-1.4\n% KENARI E-STATEMENT " + accountNumber + " " + customerName + "\n%%EOF\n")
                .getBytes(StandardCharsets.UTF_8);
        statementStore.put(key, pdf);
        long exp = Instant.now(clock).plus(Duration.ofMinutes(15)).getEpochSecond();
        String sig = sign(key + "|" + exp);
        String url = "/api/v1/m2/statements/download?key=" + key + "&exp=" + exp + "&sig=" + sig;
        return new StatementDoc(key, url, pdf);
    }

    public byte[] downloadStatement(String key, long exp, String sig) {
        if (Instant.now(clock).getEpochSecond() > exp) {
            throw new SecurityException("Presigned URL kedaluwarsa");
        }
        String expected = sign(key + "|" + exp);
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) {
            throw new SecurityException("Signature presigned URL tidak valid");
        }
        return statementStore.get(key);
    }

    public void markPoisonEventForTest(String eventId) { poisonEvents.add(eventId); }
    public int getEmailsSent() { return emailsSent.get(); }
    public List<String> getDlt() { return List.copyOf(dlt); }
    public void setClockForTest(Clock clock) { this.clock = clock; }

    public synchronized void resetForTest() {
        this.clock = Clock.systemUTC();
        businessDate = LocalDate.of(2026, 6, 15);
        accruals.clear();
        outbox.clear();
        processedEvents.clear();
        poisonEvents.clear();
        dlt.clear();
        emailsSent.set(0);
        biFastTransfers.clear();
        biFastWindow.clear();
        biFastCircuitOpen = false;
        statementStore.clear();
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
