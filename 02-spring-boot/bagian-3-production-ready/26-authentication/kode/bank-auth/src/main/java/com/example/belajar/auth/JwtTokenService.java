package com.example.belajar.auth;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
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

    private final Clock clock;
    private final byte[] signingKeyBytes;
    private final Map<String, RefreshRecord> refreshStore = new ConcurrentHashMap<>();

    @Autowired
    public JwtTokenService(Clock clock, @Value("${app.auth.jwt-secret}") String jwtSecret) {
        this.clock = clock;
        this.signingKeyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
    }

    public TokenPair issue(String sub, String role, String branchCode) {
        return issueWithFamily(sub, role, branchCode, "fam-" + UUID.randomUUID());
    }

    private TokenPair issueWithFamily(String sub, String role, String branchCode, String familyId) {
        Instant now = clock.instant();
        Instant exp = now.plusSeconds(ACCESS_TTL_SEC);

        try {
            JWTClaimsSet claimsSet = new JWTClaimsSet.Builder()
                    .subject(sub)
                    .claim("role", role)
                    .claim("branchCode", branchCode)
                    .issueTime(Date.from(now))
                    .expirationTime(Date.from(exp))
                    .build();
            SignedJWT signedJwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claimsSet);
            signedJwt.sign(new MACSigner(signingKeyBytes));

            String rt = "rt_" + UUID.randomUUID();
            refreshStore.put(rt, new RefreshRecord(familyId, sub, role, branchCode, now.getEpochSecond() + REFRESH_TTL_SEC));
            return new TokenPair(signedJwt.serialize(), rt, ACCESS_TTL_SEC);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal menandatangani JWT", ex);
        }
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
}
