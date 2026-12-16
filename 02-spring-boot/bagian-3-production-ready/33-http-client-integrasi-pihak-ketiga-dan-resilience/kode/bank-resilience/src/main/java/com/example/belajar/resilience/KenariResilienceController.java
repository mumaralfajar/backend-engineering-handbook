package com.example.belajar.resilience;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/bifast")
public class KenariResilienceController {
    private final KenariBiFastGatewayService gateway;

    public KenariResilienceController(KenariBiFastGatewayService gateway) {
        this.gateway = gateway;
    }

    public record TransferRequest(String endToEndId, long amount, String mode) {}

    @PostMapping("/transfers")
    public KenariBiFastGatewayService.TransferState transfer(@RequestBody TransferRequest body) {
        String mode = body.mode() != null ? body.mode() : "OK";
        return gateway.initiateTransfer(body.endToEndId(), body.amount(), mode);
    }

    @PostMapping("/transfers/{id}/inquire")
    public KenariBiFastGatewayService.TransferState inquire(
            @PathVariable String id,
            @RequestParam(defaultValue = "UNKNOWN") String result
    ) {
        return gateway.inquire(id, result);
    }

    @PostMapping("/webhook")
    public ResponseEntity<?> webhook(
            @RequestHeader(value = "X-Signature", required = false) String signature,
            @RequestBody String payload
    ) {
        if (!gateway.verifyWebhookSignature(payload, signature)) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Signature webhook tidak valid");
            pd.setTitle("Webhook ditolak");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(pd);
        }
        return ResponseEntity.ok(Map.of("accepted", true));
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public ProblemDetail handleCircuitOpen(IllegalStateException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE, ex.getMessage());
        pd.setTitle("Layanan eksternal sementara tidak tersedia");
        return pd;
    }
}
