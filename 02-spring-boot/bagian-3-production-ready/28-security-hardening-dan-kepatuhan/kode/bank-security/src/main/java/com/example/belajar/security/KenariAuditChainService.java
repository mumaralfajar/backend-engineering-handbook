package com.example.belajar.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

@Service
public class KenariAuditChainService {
    public record AuditEntry(long seq, String actor, String action, String prevHash, String entryHash) {}

    // Checkpoint tertandatangani HMAC untuk di-anchor secara eksternal (WORM/KMS/log eksternal).
    // Tanpa anchor eksternal, pihak yang dapat menulis ulang seluruh tabel atau memotong bagian akhir
    // tetap dapat menghasilkan rantai SHA-256 yang valid secara internal.
    public record SignedCheckpoint(long seq, String entryHash, String signatureHex) {}

    private static final String GENESIS_HASH = "0".repeat(64);
    private final List<AuditEntry> entries = new ArrayList<>();
    private final byte[] checkpointKey;

    public KenariAuditChainService(@Value("${app.audit.checkpoint-hmac-secret}") String checkpointSecret) {
        if (checkpointSecret == null || checkpointSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("app.audit.checkpoint-hmac-secret minimal 32 byte.");
        }
        this.checkpointKey = checkpointSecret.getBytes(StandardCharsets.UTF_8);
    }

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

    public synchronized SignedCheckpoint createCheckpoint() {
        if (entries.isEmpty()) {
            return new SignedCheckpoint(0L, GENESIS_HASH, signCheckpoint(0L, GENESIS_HASH));
        }
        AuditEntry last = entries.getLast();
        return new SignedCheckpoint(last.seq(), last.entryHash(), signCheckpoint(last.seq(), last.entryHash()));
    }

    public synchronized boolean verifyAgainstCheckpoint(SignedCheckpoint anchor) {
        if (!verifyChain()) {
            return false;
        }
        String expectedSig = signCheckpoint(anchor.seq(), anchor.entryHash());
        if (!MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                anchor.signatureHex().getBytes(StandardCharsets.UTF_8))) {
            return false;
        }
        if (anchor.seq() == 0L) {
            return true;
        }
        // Deteksi pemotongan ekor (tail truncation) maupun penulisan ulang seluruh rantai.
        if (entries.size() < anchor.seq()) {
            return false;
        }
        AuditEntry atSeq = entries.get((int) anchor.seq() - 1);
        return atSeq.seq() == anchor.seq() && atSeq.entryHash().equals(anchor.entryHash());
    }

    synchronized void tamperEntryForTest(int index, String forgedAction) {
        AuditEntry old = entries.get(index);
        entries.set(index, new AuditEntry(old.seq(), old.actor(), forgedAction, old.prevHash(), old.entryHash()));
    }

    synchronized void rewriteEntireChainForTest(int index, String forgedAction) {
        List<AuditEntry> snapshot = new ArrayList<>(entries);
        entries.clear();
        for (int i = 0; i < snapshot.size(); i++) {
            AuditEntry cur = snapshot.get(i);
            String action = (i == index) ? forgedAction : cur.action();
            append(cur.actor(), action);
        }
    }

    synchronized void truncateTailForTest() {
        if (!entries.isEmpty()) {
            entries.removeLast();
        }
    }

    synchronized void clearForTest() {
        entries.clear();
    }

    private String signCheckpoint(long seq, String entryHash) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(checkpointKey, "HmacSHA256"));
            byte[] sig = mac.doFinal((seq + "|" + entryHash).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(sig);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal menandatangani checkpoint audit", ex);
        }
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
