package com.example.belajar.auth;

import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class JwtTokenService {
    public record Claims(String sub, String role, String branchCode, long expEpochSec) {}
    public record TokenPair(String accessToken, String refreshToken, long expiresInSeconds) {}

    private static final class RefreshRecord {
        final String familyId;
        final String sub;
        final String role;
        final String branchCode;
        final long expiresAtEpochSec;
        boolean used;
        boolean revoked;

        RefreshRecord(String familyId, String sub, String role, String branchCode, long expiresAtEpochSec) {
            this.familyId = familyId;
            this.sub = sub;
            this.role = role;
            this.branchCode = branchCode;
            this.expiresAtEpochSec = expiresAtEpochSec;
        }
    }

    private static final long ACCESS_TTL_SEC = 15 * 60;
    private static final long REFRESH_TTL_SEC = 14L * 24 * 60 * 60;
    private static final byte[] SECRET = "bank-kenari-jwt-hmac-secret-256bit-key".getBytes(StandardCharsets.UTF_8);

    private final Clock clock;
    private final Map<String, RefreshRecord> refreshStore = new ConcurrentHashMap<>();

    public JwtTokenService(Clock clock) {
        this.clock = clock;
    }

    public TokenPair issue(String sub, String role, String branchCode) {
        return issueWithFamily(sub, role, branchCode, "fam-" + UUID.randomUUID());
    }

    private TokenPair issueWithFamily(String sub, String role, String branchCode, String familyId) {
        long now = clock.instant().getEpochSecond();
        long exp = now + ACCESS_TTL_SEC;
        String header = b64Url("{\"alg\":\"HS256\",\"typ\":\"JWT\"}");
        String payload = b64Url("{\"sub\":\"" + sub + "\",\"role\":\"" + role + "\",\"branchCode\":\"" + branchCode + "\",\"exp\":" + exp + "}");
        String sig = hmacSha256(header + "." + payload);
        String jwt = header + "." + payload + "." + sig;

        String rt = "rt_" + UUID.randomUUID();
        refreshStore.put(rt, new RefreshRecord(familyId, sub, role, branchCode, now + REFRESH_TTL_SEC));
        return new TokenPair(jwt, rt, ACCESS_TTL_SEC);
    }

    public Claims verifyAccessToken(String token) {
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            throw new IllegalArgumentException("Format token JWT tidak valid.");
        }
        String expectedSig = hmacSha256(parts[0] + "." + parts[1]);
        if (!MessageDigest.isEqual(parts[2].getBytes(StandardCharsets.UTF_8), expectedSig.getBytes(StandardCharsets.UTF_8))) {
            throw new IllegalArgumentException("Signature JWT tidak valid.");
        }
        String json = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        String sub = extractJsonString(json, "sub");
        String role = extractJsonString(json, "role");
        String branchCode = extractJsonString(json, "branchCode");
        long exp = extractJsonLong(json, "exp");
        if (exp <= clock.instant().getEpochSecond()) {
            throw new IllegalArgumentException("Access token sudah kedaluwarsa.");
        }
        return new Claims(sub, role, branchCode, exp);
    }

    public TokenPair rotateRefresh(String refreshToken) {
        RefreshRecord rec = refreshStore.get(refreshToken);
        if (rec == null) {
            throw new IllegalArgumentException("Refresh token tidak dikenal.");
        }
        if (rec.used || rec.revoked) {
            refreshStore.values().stream()
                    .filter(r -> r.familyId.equals(rec.familyId))
                    .forEach(r -> r.revoked = true);
            throw new IllegalArgumentException("Pemakaian ulang refresh token terdeteksi; keluarga token dicabut.");
        }
        if (clock.instant().getEpochSecond() >= rec.expiresAtEpochSec) {
            rec.revoked = true;
            throw new IllegalArgumentException("Refresh token kedaluwarsa.");
        }
        rec.used = true;
        return issueWithFamily(rec.sub, rec.role, rec.branchCode, rec.familyId);
    }

    private static String b64Url(String raw) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    private static String hmacSha256(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(SECRET, "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String extractJsonString(String json, String key) {
        String marker = "\"" + key + "\":\"";
        int start = json.indexOf(marker) + marker.length();
        int end = json.indexOf('"', start);
        return json.substring(start, end);
    }

    private static long extractJsonLong(String json, String key) {
        String marker = "\"" + key + "\":";
        int start = json.indexOf(marker) + marker.length();
        int end = json.indexOf('}', start);
        return Long.parseLong(json.substring(start, end).trim());
    }
}
