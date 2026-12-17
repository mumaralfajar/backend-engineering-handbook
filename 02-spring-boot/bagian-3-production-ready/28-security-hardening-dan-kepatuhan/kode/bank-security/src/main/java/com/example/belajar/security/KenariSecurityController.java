package com.example.belajar.security;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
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
            @NotBlank String fullName,
            @Pattern(regexp = "\\d{16}", message = "NIK harus 16 digit") String nik
    ) {}

    public record NikLookupRequest(
            @Pattern(regexp = "\\d{16}", message = "NIK harus 16 digit") String nik
    ) {}

    // Identitas actor HANYA berasal dari JWT terautentikasi (@AuthenticationPrincipal), bukan header X-Actor-Sub.
    @PostMapping("/customers/nik-register")
    public ResponseEntity<?> register(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody NikRegisterRequest req
    ) {
        String actor = jwt.getSubject();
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
        // Jangan kembalikan blindIndex ke client; simpan internal saja.
        return ResponseEntity.ok(Map.of("fullName", req.fullName(), "maskedNik", masked));
    }

    // Gunakan POST JSON body (bukan GET ?nik=...) agar PII NIK tidak tercatat di URL / access log.
    @PostMapping("/customers/lookup-by-nik")
    public ResponseEntity<?> findByNik(@Valid @RequestBody NikLookupRequest req) {
        String idx = crypto.blindIndex(req.nik());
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
