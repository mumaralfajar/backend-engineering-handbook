package com.example.belajar.authz;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AuthzController {
    private final ApprovalWorkflowService workflow;

    public AuthzController(ApprovalWorkflowService workflow) {
        this.workflow = workflow;
    }

    public record ProductUpdateRequest(@Positive long dailyLimit) {}
    public record HighValueTxRequest(ApprovalWorkflowService.TxType type, @Positive long amount) {}

    // Role, sub, dan branch HANYA dibaca dari JWT terverifikasi — bukan dari header X-Actor-*.
    @PutMapping("/products/{code}")
    @PreAuthorize("hasRole('BACK_OFFICE')")
    public Map<String, Object> updateProduct(
            @PathVariable String code,
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ProductUpdateRequest body
    ) {
        String role = jwt.getClaimAsString("role");
        long updated = workflow.updateProductLimit(role, code, body.dailyLimit());
        return Map.of("productCode", code, "dailyLimit", updated);
    }

    @PostMapping("/transfers/high-value")
    public ApprovalWorkflowService.ApprovalItem submitHighValue(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody HighValueTxRequest body
    ) {
        String sub = jwt.getSubject();
        String role = jwt.getClaimAsString("role");
        String branch = jwt.getClaimAsString("branch");
        return workflow.submitTransaction(sub, role, branch, body.type(), body.amount());
    }

    @PostMapping("/approvals/{id}/approve")
    public ApprovalWorkflowService.ApprovalItem approve(
            @PathVariable String id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        String sub = jwt.getSubject();
        String role = jwt.getClaimAsString("role");
        String branch = jwt.getClaimAsString("branch");
        return workflow.approve(id, sub, role, branch);
    }

    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ProblemDetail handleForbidden(SecurityException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
        pd.setTitle("Akses ditolak");
        return pd;
    }
}
