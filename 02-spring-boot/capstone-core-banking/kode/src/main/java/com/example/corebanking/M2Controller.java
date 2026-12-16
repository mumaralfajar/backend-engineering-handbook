package com.example.corebanking;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/m2")
public class M2Controller {
    private final M2AuthAuthzService authz;
    private final M2SecurityCacheService secCache;
    private final M2AsyncIntegrationService asyncSvc;

    public M2Controller(
            M2AuthAuthzService authz,
            M2SecurityCacheService secCache,
            M2AsyncIntegrationService asyncSvc
    ) {
        this.authz = authz;
        this.secCache = secCache;
        this.asyncSvc = asyncSvc;
    }

    public record LoginRequest(String sub, String role, String branchCode) {}
    public record HighValueRequest(String txType, long amount) {}
    public record ProductLimitRequest(long dailyLimit) {}
    public record NikRegisterRequest(String fullName, String nik) {}
    public record BiFastRequest(String endToEndId, String mode) {}
    public record StatementRequest(String yyyy, String mm, String accountNumber, String customerName) {}

    @PostMapping("/auth/token")
    public Map<String, String> issueToken(@RequestBody LoginRequest body) {
        return Map.of("accessToken", authz.issueToken(body.sub(), body.role(), body.branchCode()));
    }

    @PutMapping("/products/{code}")
    public Map<String, Object> updateProduct(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String code,
            @RequestBody ProductLimitRequest body
    ) {
        var actor = authz.verifyToken(authHeader);
        long updated = authz.updateProductLimit(actor, code, body.dailyLimit());
        secCache.updateProductAndEvict(code, updated);
        return Map.of("code", code, "dailyLimit", updated);
    }

    @GetMapping("/products/{code}")
    public Map<String, Object> getProduct(@PathVariable String code) {
        return Map.of("code", code, "dailyLimit", secCache.getProductLimitCached(code));
    }

    @PostMapping("/transfers/high-value")
    public M2AuthAuthzService.ApprovalTicket submitHighValue(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody HighValueRequest body
    ) {
        var maker = authz.verifyToken(authHeader);
        return authz.submitHighValue(maker, body.txType(), body.amount());
    }

    @PostMapping("/approvals/{id}/approve")
    public M2AuthAuthzService.ApprovalTicket approve(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String id
    ) {
        var checker = authz.verifyToken(authHeader);
        return authz.approve(id, checker);
    }

    @PostMapping("/reversals/{txId}")
    public M2AuthAuthzService.ReversalRecord reverse(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String txId
    ) {
        var checker = authz.verifyToken(authHeader);
        return authz.reverseTransaction(txId, checker);
    }

    @PostMapping("/customers/nik")
    public ResponseEntity<?> registerNik(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody NikRegisterRequest body
    ) {
        var actor = authz.verifyToken(authHeader);
        if (!secCache.checkRateLimit(actor.sub(), 3)) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, "Rate limit terlampaui");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, "60")
                    .body(pd);
        }
        var rec = secCache.registerCustomerNik(actor.sub(), body.fullName(), body.nik());
        return ResponseEntity.ok(Map.of("fullName", rec.fullName(), "maskedNik", rec.maskedNik()));
    }

    @GetMapping("/accounts/{accountNumber}/balance")
    public ResponseEntity<Map<String, Object>> liveBalance(@PathVariable String accountNumber) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("accountNumber", accountNumber, "cached", false));
    }

    @PostMapping("/eod/run")
    public M2AsyncIntegrationService.EodSummary runEod(@RequestParam(defaultValue = "false") boolean rollDate) {
        return asyncSvc.runEod(
                List.of(new AccountEntity("9010000017", "CIF-01", "ACTIVE", new BigDecimal("10000000.00"))),
                rollDate
        );
    }

    @PostMapping("/bifast/transfers")
    public M2AsyncIntegrationService.BiFastState biFast(@RequestBody BiFastRequest body) {
        return asyncSvc.sendBiFast(body.endToEndId(), body.mode());
    }

    @PostMapping("/statements/generate")
    public Map<String, String> generateStatement(@RequestBody StatementRequest body) {
        var doc = asyncSvc.generateStatement(body.yyyy(), body.mm(), body.accountNumber(), body.customerName());
        return Map.of("objectKey", doc.objectKey(), "presignedUrl", doc.presignedUrl());
    }

    @GetMapping("/statements/download")
    public ResponseEntity<byte[]> downloadStatement(
            @RequestParam String key,
            @RequestParam long exp,
            @RequestParam String sig
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE)
                .body(asyncSvc.downloadStatement(key, exp, sig));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public ProblemDetail handleUnauthorized(IllegalArgumentException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, ex.getMessage());
    }

    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ProblemDetail handleForbidden(SecurityException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public ProblemDetail handleConflict(IllegalStateException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
    }
}
