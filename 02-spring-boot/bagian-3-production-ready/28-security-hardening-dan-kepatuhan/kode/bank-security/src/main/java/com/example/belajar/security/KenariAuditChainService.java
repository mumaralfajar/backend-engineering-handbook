package com.example.belajar.security;

import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

@Service
public class KenariAuditChainService {
    public record AuditEntry(long seq, String actor, String action, String prevHash, String entryHash) {}

    private static final String GENESIS_HASH = "0".repeat(64);
    private final List<AuditEntry> entries = new ArrayList<>();

    public synchronized AuditEntry append(String actor, String action) {
        String prev = entries.isEmpty() ? GENESIS_HASH : entries.getLast().entryHash();
        long seq = entries.size() + 1L;
        String hash = computeHash(prev, seq, actor, action);
        AuditEntry entry = new AuditEntry(seq, actor, action, prev, hash);
        entries.add(entry);
        return entry;
    }

    public synchronized boolean verifyChain() {
        String expectedPrev = GENESIS_HASH;
        for (AuditEntry e : entries) {
            if (!e.prevHash().equals(expectedPrev)) {
                return false;
            }
            String actualHash = computeHash(e.prevHash(), e.seq(), e.actor(), e.action());
            if (!actualHash.equals(e.entryHash())) {
                return false;
            }
            expectedPrev = e.entryHash();
        }
        return true;
    }

    synchronized void tamperEntryForTest(int index, String forgedAction) {
        AuditEntry old = entries.get(index);
        entries.set(index, new AuditEntry(old.seq(), old.actor(), forgedAction, old.prevHash(), old.entryHash()));
    }

    synchronized void clearForTest() {
        entries.clear();
    }

    private String computeHash(String prevHash, long seq, String actor, String action) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String payload = prevHash + "|" + seq + "|" + actor + "|" + action;
            return HexFormat.of().formatHex(md.digest(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal menghitung hash audit", ex);
        }
    }
}
