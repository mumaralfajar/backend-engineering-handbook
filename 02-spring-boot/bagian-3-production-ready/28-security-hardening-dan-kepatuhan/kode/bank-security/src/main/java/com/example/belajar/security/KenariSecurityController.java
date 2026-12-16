package com.example.belajar.security;

import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/v1")
public class KenariSecurityController {
    private record StoredCustomer(String fullName, String nikEncrypted, String maskedNik) {}

    private final KenariNikCryptoService crypto;
    private final KenariAuditChainService audit;
    private final KenariRateBucketService rateBucket;
    private final Map<String, StoredCustomer> customersByBlindIndex = new ConcurrentHashMap<>();

    public KenariSecurityController(
            KenariNikCryptoService crypto,
            KenariAuditChainService audit,
            KenariRateBucketService rateBucket
    ) {
        this.crypto = crypto;
        this.audit = audit;
        this.rateBucket = rateBucket;
    }

    public record NikRegisterRequest(
            String fullName,
            @Pattern(regexp = "\\d{16}", message = "NIK harus 16 digit") String nik
    ) {}

    @PostMapping("/customers/nik-register")
    public ResponseEntity<?> register(
            @RequestHeader(value = "X-Actor-Sub", defaultValue = "cs-901") String actor,
            @RequestBody NikRegisterRequest req
    ) {
        KenariRateBucketService.RateDecision decision = rateBucket.tryConsume(actor);
        if (!decision.allowed()) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, "Batas permintaan terlampaui");
            pd.setTitle("Rate limit terlampaui");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()))
                    .body(pd);
        }
        String encrypted = crypto.encryptNik(req.nik());
        String blindIndex = crypto.blindIndex(req.nik());
        String masked = crypto.maskNik(req.nik());
        customersByBlindIndex.put(blindIndex, new StoredCustomer(req.fullName(), encrypted, masked));
        audit.append(actor, "REGISTER_NIK:" + masked);
        return ResponseEntity.ok(Map.of("fullName", req.fullName(), "maskedNik", masked, "blindIndex", blindIndex));
    }

    @GetMapping("/customers/by-nik")
    public ResponseEntity<?> findByNik(@RequestParam String nik) {
        String idx = crypto.blindIndex(nik);
        StoredCustomer found = customersByBlindIndex.get(idx);
        if (found == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(Map.of("fullName", found.fullName(), "maskedNik", found.maskedNik()));
    }

    @GetMapping("/audit/verify")
    public Map<String, Object> verifyAudit() {
        return Map.of("chainValid", audit.verifyChain());
    }
}
