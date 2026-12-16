package com.example.belajar.resilience;

import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class KenariBiFastGatewayService {
    public enum TransferStatus { INITIATED, SENT, SUCCESS, FAILED, UNKNOWN, INVESTIGATION }

    public record TransferState(
            String endToEndId,
            long amount,
            String escrowAccount,
            TransferStatus status,
            int inquiryAttempts,
            boolean refunded
    ) {}

    private final Map<String, TransferState> transfers = new ConcurrentHashMap<>();
    private final Deque<Boolean> recentOutcomes = new ArrayDeque<>();
    private final int windowSize = 4;
    private boolean circuitOpen = false;
    private final String webhookSecret = "kenari-bifast-webhook-secret";

    public synchronized TransferState initiateTransfer(String endToEndId, long amount, String simulatedMode) {
        if (circuitOpen) {
            throw new IllegalStateException("Circuit breaker BI-FAST terbuka: layanan sementara ditolak cepat");
        }
        if ("TIMEOUT".equals(simulatedMode)) {
            recordOutcome(false);
            TransferState state = new TransferState(endToEndId, amount, "2-3000", TransferStatus.UNKNOWN, 0, false);
            transfers.put(endToEndId, state);
            return state;
        }
        if ("ERROR".equals(simulatedMode)) {
            recordOutcome(false);
            TransferState state = new TransferState(endToEndId, amount, "2-3000", TransferStatus.FAILED, 0, true);
            transfers.put(endToEndId, state);
            return state;
        }
        recordOutcome(true);
        TransferState state = new TransferState(endToEndId, amount, "2-3000", TransferStatus.SENT, 0, false);
        transfers.put(endToEndId, state);
        return state;
    }

    public synchronized TransferState inquire(String endToEndId, String simulatedResult) {
        TransferState current = transfers.get(endToEndId);
        if (current == null) {
            throw new IllegalArgumentException("Transfer tidak ditemukan: " + endToEndId);
        }
        int nextAttempts = current.inquiryAttempts() + 1;
        TransferStatus nextStatus = current.status();
        boolean refunded = current.refunded();

        if ("SUCCESS".equals(simulatedResult)) {
            nextStatus = TransferStatus.SUCCESS;
        } else if ("FAILED".equals(simulatedResult)) {
            nextStatus = TransferStatus.FAILED;
            refunded = true;
        } else if (nextAttempts >= 30) {
            nextStatus = TransferStatus.INVESTIGATION;
        } else {
            nextStatus = TransferStatus.UNKNOWN;
        }
        TransferState updated = new TransferState(endToEndId, current.amount(), current.escrowAccount(), nextStatus, nextAttempts, refunded);
        transfers.put(endToEndId, updated);
        return updated;
    }

    public boolean verifyWebhookSignature(String payload, String providedHex) {
        if (providedHex == null) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8))).getBytes(StandardCharsets.UTF_8);
            byte[] actual = providedHex.getBytes(StandardCharsets.UTF_8);
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception ex) {
            return false;
        }
    }

    public String signForTest(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private void recordOutcome(boolean success) {
        recentOutcomes.addLast(success);
        if (recentOutcomes.size() > windowSize) {
            recentOutcomes.removeFirst();
        }
        if (recentOutcomes.size() == windowSize) {
            long failures = recentOutcomes.stream().filter(ok -> !ok).count();
            if (failures * 2 >= windowSize) {
                circuitOpen = true;
            }
        }
    }

    public synchronized boolean isCircuitOpen() {
        return circuitOpen;
    }

    public synchronized void resetForTest() {
        transfers.clear();
        recentOutcomes.clear();
        circuitOpen = false;
    }
}
