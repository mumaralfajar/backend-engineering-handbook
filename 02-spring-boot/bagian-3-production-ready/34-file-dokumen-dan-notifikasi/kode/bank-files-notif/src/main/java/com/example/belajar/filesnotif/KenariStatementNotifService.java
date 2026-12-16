package com.example.belajar.filesnotif;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
public class KenariStatementNotifService {
    private static final Pattern RAW_NIK_PATTERN = Pattern.compile("\\b\\d{16}\\b");

    public record StatementResult(String objectKey, String presignedUrl, long expiresAtEpochSec) {}

    private Clock clock;
    private final Map<String, byte[]> storage = new ConcurrentHashMap<>();
    private final Set<String> sentNotificationKeys = ConcurrentHashMap.newKeySet();
    private final List<String> mailpitOutbox = Collections.synchronizedList(new ArrayList<>());
    private final String urlSecret = "kenari-presign-secret-key";

    @Autowired
    public KenariStatementNotifService() {
        this(Clock.systemUTC());
    }

    public KenariStatementNotifService(Clock clock) {
        this.clock = clock;
    }

    public boolean isValidMagicByte(byte[] bytes, String expectedType) {
        if (bytes == null || bytes.length < 5) {
            return false;
        }
        if ("PDF".equals(expectedType)) {
            return bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-';
        }
        if ("PNG".equals(expectedType)) {
            return (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
        }
        return false;
    }

    public StatementResult generateStatement(String yyyy, String mm, String accountNumber, String customerName, long endingBalance) {
        String key = "statements/" + yyyy + "/" + mm + "/" + accountNumber + ".pdf";
        String bodyText = "BANK KENARI E-STATEMENT | REK=" + accountNumber + " | NAMA=" + customerName + " | SALDO=" + endingBalance;
        if (RAW_NIK_PATTERN.matcher(bodyText).find()) {
            throw new IllegalStateException("NIK mentah dilarang muncul di e-statement PDF");
        }
        byte[] pdfBytes = ("%PDF-1.4\n% " + bodyText + "\n%%EOF\n").getBytes(StandardCharsets.UTF_8);
        storage.put(key, pdfBytes);

        long exp = Instant.now(clock).plus(Duration.ofMinutes(15)).getEpochSecond();
        String sig = signKeyAndExpiry(key, exp);
        String url = "/api/v1/statements/download?key=" + key + "&exp=" + exp + "&sig=" + sig;
        return new StatementResult(key, url, exp);
    }

    public byte[] downloadStatement(String key, long expEpochSec, String sig) {
        if (Instant.now(clock).getEpochSecond() > expEpochSec) {
            throw new SecurityException("Presigned URL sudah kedaluwarsa melewati 15 menit");
        }
        String expected = signKeyAndExpiry(key, expEpochSec);
        if (sig == null || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) {
            throw new SecurityException("Signature presigned URL tidak valid");
        }
        byte[] data = storage.get(key);
        if (data == null) {
            throw new IllegalArgumentException("Dokumen tidak ditemukan: " + key);
        }
        return data;
    }

    public boolean sendNotificationOnce(String notificationKey, String recipientEmail, String subject) {
        if (!sentNotificationKeys.add(notificationKey)) {
            return false;
        }
        mailpitOutbox.add(recipientEmail + "|" + subject);
        return true;
    }

    public List<String> getMailpitOutbox() {
        return List.copyOf(mailpitOutbox);
    }

    public void setClockForTest(Clock clock) {
        this.clock = clock;
    }

    public void resetForTest() {
        this.clock = Clock.systemUTC();
        storage.clear();
        sentNotificationKeys.clear();
        mailpitOutbox.clear();
    }

    private String signKeyAndExpiry(String key, long exp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(urlSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String payload = key + "|" + exp;
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
