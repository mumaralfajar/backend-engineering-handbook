package com.example.corebanking;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class M2AuthAuthzService {
    public record JwtPrincipal(String sub, String role, String branchCode, long expEpochSec) {}
    public record ApprovalTicket(String id, String txType, long amount, String branchCode, String makerSub,
                                 boolean holdPlaced, LocalDate businessDate, String status, String checkerSub) {}
    public record ReversalRecord(String originalTxId, String reversalTxId, String approvedBy) {}

    private Clock clock;
    private final String jwtSecret;
    private final Map<String, ApprovalTicket> approvals = new ConcurrentHashMap<>();
    private final Map<String, ReversalRecord> reversalsByOriginalTx = new ConcurrentHashMap<>();
    private final Map<String, Long> productLimits = new ConcurrentHashMap<>(Map.of("TAB-REGULER", 50_000_000L));

    @Autowired
    public M2AuthAuthzService(@Value("${app.m2.jwt-secret}") String jwtSecret) {
        this(Clock.systemUTC(), jwtSecret);
    }

    public M2AuthAuthzService(Clock clock) {
        this(clock, "dev-only-kenari-m2-jwt-signing-secret-32b!");
    }

    public M2AuthAuthzService(Clock clock, String jwtSecret) {
        this.clock = clock;
        this.jwtSecret = jwtSecret;
    }

    public String issueToken(String sub, String role, String branchCode) {
        long exp = Instant.now(clock).plusSeconds(900).getEpochSecond();
        String payload = sub + "|" + role + "|" + branchCode + "|" + exp;
        String encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return encoded + "." + hmac(encoded);
    }

    public JwtPrincipal verifyToken(String bearerHeader) {
        if (bearerHeader == null || !bearerHeader.startsWith("Bearer ")) {
            throw new IllegalArgumentException("Header Authorization Bearer wajib diisi");
        }
        String token = bearerHeader.substring(7).trim();
        String[] parts = token.split("\\.");
        if (parts.length != 2) {
            throw new IllegalArgumentException("Format JWT tidak valid");
        }
        String expectedSig = hmac(parts[0]);
        if (!MessageDigest.isEqual(expectedSig.getBytes(StandardCharsets.UTF_8), parts[1].getBytes(StandardCharsets.UTF_8))) {
            throw new IllegalArgumentException("Signature JWT tidak valid");
        }
        String[] claims = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8).split("\\|");
        long exp = Long.parseLong(claims[3]);
        if (Instant.now(clock).getEpochSecond() > exp) {
            throw new IllegalArgumentException("Token JWT sudah kedaluwarsa");
        }
        return new JwtPrincipal(claims[0], claims[1], claims[2], exp);
    }

    public long updateProductLimit(JwtPrincipal actor, String productCode, long newLimit) {
        if (!"BACKOFFICE".equals(actor.role()) && !"BACK_OFFICE".equals(actor.role())) {
            throw new SecurityException("Role " + actor.role() + " tidak diizinkan mengubah produk");
        }
        productLimits.put(productCode, newLimit);
        return newLimit;
    }

    public ApprovalTicket submitHighValue(JwtPrincipal maker, String txType, long amount) {
        if (!"TELLER".equals(maker.role()) && !"SUPERVISOR".equals(maker.role())) {
            throw new SecurityException("Role tidak berwenang mengajukan transaksi");
        }
        boolean needsApproval = ("DEPOSIT".equals(txType) && amount > 100_000_000L)
                || ("TRANSFER_DEBIT".equals(txType) && amount > 25_000_000L);
        String id = UUID.randomUUID().toString();
        boolean hold = needsApproval && "TRANSFER_DEBIT".equals(txType);
        String status = needsApproval ? "PENDING_APPROVAL" : "POSTED";
        ApprovalTicket ticket = new ApprovalTicket(
                id, txType, amount, maker.branchCode(), maker.sub(), hold, LocalDate.now(clock), status, null
        );
        approvals.put(id, ticket);
        return ticket;
    }

    public ApprovalTicket approve(String id, JwtPrincipal checker) {
        ApprovalTicket t = approvals.get(id);
        if (t == null) {
            throw new IllegalArgumentException("Approval tidak ditemukan");
        }
        if (!"SUPERVISOR".equals(checker.role())) {
            throw new SecurityException("Hanya SUPERVISOR yang dapat menyetujui");
        }
        if (t.makerSub().equals(checker.sub())) {
            throw new SecurityException("Maker tidak boleh menyetujui pengajuannya sendiri");
        }
        if (!t.branchCode().equals(checker.branchCode())) {
            throw new SecurityException("Supervisor lintas cabang ditolak");
        }
        if (LocalDate.now(clock).isAfter(t.businessDate())) {
            ApprovalTicket expired = new ApprovalTicket(
                    t.id(), t.txType(), t.amount(), t.branchCode(), t.makerSub(), false, t.businessDate(), "EXPIRED", null
            );
            approvals.put(id, expired);
            return expired;
        }
        ApprovalTicket posted = new ApprovalTicket(
                t.id(), t.txType(), t.amount(), t.branchCode(), t.makerSub(), false, t.businessDate(), "POSTED", checker.sub()
        );
        approvals.put(id, posted);
        return posted;
    }

    public ReversalRecord reverseTransaction(String originalTxId, JwtPrincipal checker) {
        if (!"SUPERVISOR".equals(checker.role())) {
            throw new SecurityException("Reversal memerlukan persetujuan SUPERVISOR");
        }
        if (reversalsByOriginalTx.containsKey(originalTxId)) {
            throw new IllegalStateException("Jurnal asal sudah pernah di-reversal: " + originalTxId);
        }
        ReversalRecord rec = new ReversalRecord(originalTxId, "REV-" + originalTxId, checker.sub());
        reversalsByOriginalTx.put(originalTxId, rec);
        return rec;
    }

    public void setClockForTest(Clock clock) {
        this.clock = clock;
    }

    public void resetForTest() {
        this.clock = Clock.systemUTC();
        approvals.clear();
        reversalsByOriginalTx.clear();
    }

    private String hmac(String input) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(jwtSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
