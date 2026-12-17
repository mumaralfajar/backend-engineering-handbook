package com.example.corebanking;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class M2SecurityCacheService {
    public record CustomerSecureRecord(String fullName, String nikEncrypted, String maskedNik) {}
    public record AuditRow(long seq, String actor, String action, String prevHash, String hash) {}
    private record CachedProduct(String code, long dailyLimit, Instant expiresAt) {}
    private static final class Bucket { long window; int count; }

    private final SecretKey aesKey;
    private final SecretKey hmacKey;
    private final SecureRandom random = new SecureRandom();

    private final Map<String, CustomerSecureRecord> byBlindIndex = new ConcurrentHashMap<>();
    private final List<AuditRow> auditLog = Collections.synchronizedList(new ArrayList<>());
    private final Map<String, Bucket> rateBuckets = new ConcurrentHashMap<>();
    private final Map<String, Long> productSource = new ConcurrentHashMap<>(Map.of("TAB-REGULER", 50_000_000L));
    private final Map<String, CachedProduct> productCache = new ConcurrentHashMap<>();
    private final AtomicInteger productSourceReads = new AtomicInteger();

    private Clock clock;

    @Autowired
    public M2SecurityCacheService(
            @Value("${app.m2.aes-key-base64}") String aesKeyBase64,
            @Value("${app.m2.hmac-key-base64}") String hmacKeyBase64) {
        this(Clock.systemUTC(), aesKeyBase64, hmacKeyBase64);
    }

    public M2SecurityCacheService(Clock clock) {
        this(clock,
                Base64.getEncoder().encodeToString("dev-only-m2-aes256-key-32-bytes!".getBytes(StandardCharsets.UTF_8)),
                Base64.getEncoder().encodeToString("dev-only-m2-hmac256-key-32-bytes".getBytes(StandardCharsets.UTF_8)));
    }

    public M2SecurityCacheService(Clock clock, String aesKeyBase64, String hmacKeyBase64) {
        this.clock = clock;
        this.aesKey = new SecretKeySpec(Base64.getDecoder().decode(aesKeyBase64), "AES");
        this.hmacKey = new SecretKeySpec(Base64.getDecoder().decode(hmacKeyBase64), "HmacSHA256");
    }

    public boolean checkRateLimit(String actorSub, int limitPerMinute) {
        long nowSec = Instant.now(clock).getEpochSecond();
        long win = nowSec / 60L;
        Bucket b = rateBuckets.computeIfAbsent(actorSub, k -> new Bucket());
        synchronized (b) {
            if (b.window != win) {
                b.window = win;
                b.count = 0;
            }
            if (b.count >= limitPerMinute) {
                return false;
            }
            b.count++;
            return true;
        }
    }

    public CustomerSecureRecord registerCustomerNik(String actor, String fullName, String nik) {
        String encrypted = encryptNik(nik);
        String idx = blindIndex(nik);
        String masked = nik.substring(0, 4) + "********" + nik.substring(12);
        CustomerSecureRecord rec = new CustomerSecureRecord(fullName, encrypted, masked);
        byBlindIndex.put(idx, rec);
        appendAudit(actor, "CIF_REGISTER:" + masked);
        return rec;
    }

    public Optional<CustomerSecureRecord> findByNik(String nik) {
        return Optional.ofNullable(byBlindIndex.get(blindIndex(nik)));
    }

    public synchronized void appendAudit(String actor, String action) {
        String prev = auditLog.isEmpty() ? "0".repeat(64) : auditLog.getLast().hash();
        long seq = auditLog.size() + 1L;
        String hash = sha256(prev + "|" + seq + "|" + actor + "|" + action);
        auditLog.add(new AuditRow(seq, actor, action, prev, hash));
    }

    public synchronized boolean verifyAuditChain() {
        String prev = "0".repeat(64);
        for (AuditRow row : auditLog) {
            if (!row.prevHash().equals(prev)) return false;
            if (!sha256(row.prevHash() + "|" + row.seq() + "|" + row.actor() + "|" + row.action()).equals(row.hash())) return false;
            prev = row.hash();
        }
        return true;
    }

    public synchronized void tamperAuditForTest(int idx, String forgedAction) {
        AuditRow r = auditLog.get(idx);
        auditLog.set(idx, new AuditRow(r.seq(), r.actor(), forgedAction, r.prevHash(), r.hash()));
    }

    public long getProductLimitCached(String code) {
        Instant now = Instant.now(clock);
        CachedProduct cp = productCache.get(code);
        if (cp != null && now.isBefore(cp.expiresAt())) {
            return cp.dailyLimit();
        }
        productSourceReads.incrementAndGet();
        long val = productSource.getOrDefault(code, 50_000_000L);
        productCache.put(code, new CachedProduct(code, val, now.plus(Duration.ofMinutes(5))));
        return val;
    }

    public void updateProductAndEvict(String code, long newLimit) {
        productSource.put(code, newLimit);
        productCache.remove(code);
    }

    public int getProductSourceReads() {
        return productSourceReads.get();
    }

    public void setClockForTest(Clock clock) {
        this.clock = clock;
    }

    public synchronized void resetForTest() {
        this.clock = Clock.systemUTC();
        byBlindIndex.clear();
        auditLog.clear();
        rateBuckets.clear();
        productCache.clear();
        productSourceReads.set(0);
        productSource.put("TAB-REGULER", 50_000_000L);
    }

    private String encryptNik(String nik) {
        try {
            byte[] iv = new byte[12];
            random.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(128, iv));
            byte[] ct = c.doFinal(nik.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(ct, 0, out, iv.length, ct.length);
            return Base64.getEncoder().encodeToString(out);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private String blindIndex(String nik) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(hmacKey);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(nik.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private String sha256(String input) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
