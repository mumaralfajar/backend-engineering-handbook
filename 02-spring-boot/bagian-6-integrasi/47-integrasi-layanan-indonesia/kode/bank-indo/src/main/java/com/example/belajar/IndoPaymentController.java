package com.example.belajar;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/v1.0")
public class IndoPaymentController {

    private final IndoPaymentService service;

    public IndoPaymentController(IndoPaymentService service) {
        this.service = service;
    }

    @PostMapping("/access-token/b2b")
    public Map<String, Object> accessTokenB2b(
            @RequestHeader("X-CLIENT-KEY") String clientKey,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature) {
        return service.issueB2bToken(clientKey, timestamp, signature, Instant.now());
    }

    @PostMapping("/transfer-intrabank")
    public Map<String, Object> transferIntrabank(
            @RequestHeader("Authorization") String authHeader,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature,
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestHeader(value = "X-PARTNER-ID", defaultValue = "fintech-01") String partnerId,
            @RequestBody String rawBody) {
        String token = authHeader.replaceFirst("(?i)^Bearer\\s+", "");
        boolean ok = service.verifySymmetricSignature(
                "POST",
                "/v1.0/transfer-intrabank",
                token,
                rawBody,
                timestamp,
                "snap-client-secret",
                signature);
        if (!ok) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4011700: Signature simetris tidak valid");
        }
        return service.processTransferWithExternalId(partnerId, LocalDate.now(), externalId, 250_000L);
    }

    @PostMapping("/qris/dynamic")
    public Map<String, Object> createDynamicQris(@RequestBody Map<String, Object> req) {
        String merchant = String.valueOf(req.getOrDefault("merchantName", "KOPI CONTOH"));
        long amount = ((Number) req.getOrDefault("amountIdr", 25000)).longValue();
        String payload = service.generateDynamicQrisPayload(merchant, amount);
        return Map.of("payload", payload, "crcValid", service.verifyQrisCrc16(payload));
    }

    @PostMapping("/bifast/transfer")
    public Map<String, Object> biFastTransfer(
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestBody Map<String, Object> req) {
        String fromAcc = String.valueOf(req.getOrDefault("fromAccount", "1001001"));
        String toBank = String.valueOf(req.getOrDefault("toBankCode", "BMRIIDJA"));
        long amount = ((Number) req.getOrDefault("amountIdr", 100_000)).longValue();
        return service.simulateBiFastTransfer(externalId, fromAcc, toBank, amount);
    }
}
