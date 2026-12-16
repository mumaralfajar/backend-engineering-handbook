package com.example.belajar.authz;

import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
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

    @PutMapping("/products/{code}")
    public Map<String, Object> updateProduct(
            @PathVariable String code,
            @RequestHeader("X-Actor-Role") String role,
            @RequestBody ProductUpdateRequest body
    ) {
        long updated = workflow.updateProductLimit(role, code, body.dailyLimit());
        return Map.of("productCode", code, "dailyLimit", updated);
    }

    @PostMapping("/transfers/high-value")
    public ApprovalWorkflowService.ApprovalItem submitHighValue(
            @RequestHeader("X-Actor-Sub") String sub,
            @RequestHeader("X-Actor-Role") String role,
            @RequestHeader("X-Actor-Branch") String branch,
            @RequestBody HighValueTxRequest body
    ) {
        return workflow.submitTransaction(sub, role, branch, body.type(), body.amount());
    }

    @PostMapping("/approvals/{id}/approve")
    public ApprovalWorkflowService.ApprovalItem approve(
            @PathVariable String id,
            @RequestHeader("X-Actor-Sub") String sub,
            @RequestHeader("X-Actor-Role") String role,
            @RequestHeader("X-Actor-Branch") String branch
    ) {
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
