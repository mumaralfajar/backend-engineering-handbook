package com.example.belajar;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/v1.0")
public class IndoPaymentController {

    private static final Pattern AMOUNT_PATTERN = Pattern.compile("\"amount\"\\s*:\\s*(\\d+)");

    private final IndoPaymentService service;
    private final Clock clock;

    public IndoPaymentController(IndoPaymentService service, Clock clock) {
        this.service = service;
        this.clock = clock;
    }

    @PostMapping("/access-token/b2b")
    public Map<String, Object> accessTokenB2b(
            @RequestHeader("X-CLIENT-KEY") String clientKey,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature) {
        return service.issueB2bToken(clientKey, timestamp, signature);
    }

    @PostMapping("/transfer-intrabank")
    public Map<String, Object> transferIntrabank(
            @RequestHeader("Authorization") String authHeader,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature,
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestHeader(value = "X-PARTNER-ID", defaultValue = "partner-01") String partnerId,
            @RequestBody String rawBody) {
        String token = authHeader.replaceFirst("(?i)^Bearer\\s+", "");
        service.validateAccessTokenAndTimestamp(partnerId, token, timestamp);
        String secret = service.getPartnerSecret(partnerId);
        boolean ok = service.verifySymmetricSignature(
                "POST",
                "/v1.0/transfer-intrabank",
                token,
                rawBody,
                timestamp,
                secret,
                signature);
        if (!ok) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4011700: Signature simetris tidak valid");
        }
        long amountIdr = parseAmount(rawBody);
        return service.processTransferWithExternalId(partnerId, LocalDate.now(clock), externalId, amountIdr);
    }

    @PostMapping("/qris/dynamic")
    public Map<String, Object> createDynamicQris(@RequestBody Map<String, Object> req) {
        String merchant = String.valueOf(req.getOrDefault("merchantName", "KOPI CONTOH"));
        long amount = ((Number) req.getOrDefault("amountIdr", 25000)).longValue();
        String payload = service.generateDynamicQrisPayload(merchant, amount);
        return Map.of("simulationMode", true, "payload", payload, "crcValid", service.verifyQrisCrc16(payload));
    }

    @PostMapping("/bifast/transfer")
    public Map<String, Object> biFastTransfer(
            @RequestHeader("Authorization") String authHeader,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader(value = "X-PARTNER-ID", defaultValue = "partner-01") String partnerId,
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestBody Map<String, Object> req) {
        String token = authHeader.replaceFirst("(?i)^Bearer\\s+", "");
        service.validateAccessTokenAndTimestamp(partnerId, token, timestamp);
        String fromAcc = String.valueOf(req.getOrDefault("fromAccount", "1001001"));
        String toBank = String.valueOf(req.getOrDefault("toBankCode", "BMRIIDJA"));
        long amount = ((Number) req.getOrDefault("amountIdr", 100_000)).longValue();
        return service.simulateBiFastTransfer(externalId, fromAcc, toBank, amount);
    }

    private static long parseAmount(String rawBody) {
        Matcher m = AMOUNT_PATTERN.matcher(rawBody);
        if (!m.find()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Field amount wajib ada di body");
        }
        return Long.parseLong(m.group(1));
    }
}
