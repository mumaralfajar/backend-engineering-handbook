package com.example.belajar;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class IndoPaymentService {

    private final Map<String, PublicKey> partnerKeys = new ConcurrentHashMap<>();
    private final Set<String> usedExternalIds = ConcurrentHashMap.newKeySet();
    private final Map<String, Map<String, Object>> biFastLedger = new ConcurrentHashMap<>();

    public void registerPartnerPublicKey(String clientKey, PublicKey publicKey) {
        partnerKeys.put(clientKey, publicKey);
    }

    public Map<String, Object> issueB2bToken(
            String clientKey, String timestampIso, String signatureBase64, Instant serverNow) {
        Instant reqTime = Instant.parse(timestampIso);
        long diffSeconds = Math.abs(Duration.between(reqTime, serverNow).getSeconds());
        if (diffSeconds > 300) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: X-TIMESTAMP melebihi toleransi 5 menit");
        }
        PublicKey pk = partnerKeys.get(clientKey);
        if (pk == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: Client key tidak terdaftar");
        }
        try {
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initVerify(pk);
            sig.update((clientKey + "|" + timestampIso).getBytes(StandardCharsets.UTF_8));
            boolean valid = sig.verify(Base64.getDecoder().decode(signatureBase64));
            if (!valid) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: Signature asimetris tidak valid");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: Gagal memverifikasi signature");
        }
        return Map.of(
                "responseCode", "2007300",
                "accessToken", "snap-b2b-" + clientKey + "-900",
                "tokenType", "Bearer",
                "expiresIn", 900);
    }

    public boolean verifySymmetricSignature(
            String method,
            String relativePath,
            String accessToken,
            String minifiedBody,
            String timestampIso,
            String clientSecret,
            String providedSignatureBase64) {
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            byte[] bodyHash = sha256.digest(minifiedBody.getBytes(StandardCharsets.UTF_8));
            String bodyHashHex = HexFormat.of().formatHex(bodyHash).toLowerCase();
            String stringToSign = method.toUpperCase() + ":" + relativePath + ":" + accessToken
                    + ":" + bodyHashHex + ":" + timestampIso;

            Mac hmac = Mac.getInstance("HmacSHA512");
            hmac.init(new SecretKeySpec(clientSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            String expectedBase64 = Base64.getEncoder()
                    .encodeToString(hmac.doFinal(stringToSign.getBytes(StandardCharsets.UTF_8)));

            return MessageDigest.isEqual(
                    expectedBase64.getBytes(StandardCharsets.UTF_8),
                    providedSignatureBase64.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ex) {
            return false;
        }
    }

    public Map<String, Object> processTransferWithExternalId(
            String partnerId, LocalDate businessDate, String externalId, long amountIdr) {
        String key = partnerId + ":" + businessDate + ":" + externalId;
        if (!usedExternalIds.add(key)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "4091701: X-EXTERNAL-ID duplikat hari ini");
        }
        return Map.of(
                "responseCode", "2001700",
                "externalId", externalId,
                "amountIdr", amountIdr,
                "status", "SUCCESS");
    }

    public String generateDynamicQrisPayload(String merchantName, long amountIdr) {
        String base = tlv("00", "01")
                + tlv("01", "12")
                + tlv("52", "5812")
                + tlv("53", "360")
                + tlv("54", String.valueOf(amountIdr))
                + tlv("58", "ID")
                + tlv("59", merchantName)
                + tlv("60", "BANDUNG")
                + "6304";
        return base + computeCrc16Ccitt(base);
    }

    public boolean verifyQrisCrc16(String payload) {
        if (payload == null || payload.length() < 8) {
            return false;
        }
        String withoutCrc = payload.substring(0, payload.length() - 4);
        String providedCrc = payload.substring(payload.length() - 4);
        return computeCrc16Ccitt(withoutCrc).equalsIgnoreCase(providedCrc);
    }

    public Map<String, Object> simulateBiFastTransfer(String externalId, String fromAcc, String toBank, long amountIdr) {
        return biFastLedger.computeIfAbsent(externalId, k -> Map.of(
                "externalId", k,
                "fromAccount", fromAcc,
                "toBankCode", toBank,
                "amountIdr", amountIdr,
                "status", "SETTLED"));
    }

    private static String tlv(String tag, String value) {
        return tag + String.format("%02d", value.length()) + value;
    }

    public static String computeCrc16Ccitt(String input) {
        int crc = 0xFFFF;
        for (byte b : input.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                if ((crc & 0x8000) != 0) {
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    crc = (crc << 1) & 0xFFFF;
                }
            }
        }
        return String.format("%04X", crc);
    }
}
