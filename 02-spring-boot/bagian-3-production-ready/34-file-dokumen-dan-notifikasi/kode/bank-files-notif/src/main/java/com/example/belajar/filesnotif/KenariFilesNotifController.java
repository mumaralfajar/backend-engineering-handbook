package com.example.belajar.filesnotif;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class KenariFilesNotifController {
    private final KenariStatementNotifService service;

    public KenariFilesNotifController(KenariStatementNotifService service) {
        this.service = service;
    }

    public record GenerateRequest(String yyyy, String mm, String accountNumber, String customerName, long endingBalance) {}
    public record NotifyRequest(String notificationKey, String recipientEmail, String subject) {}

    @PostMapping("/statements/generate")
    public KenariStatementNotifService.StatementResult generate(@RequestBody GenerateRequest body) {
        return service.generateStatement(body.yyyy(), body.mm(), body.accountNumber(), body.customerName(), body.endingBalance());
    }

    @GetMapping("/statements/download")
    public ResponseEntity<byte[]> download(
            @RequestParam String key,
            @RequestParam long exp,
            @RequestParam String sig
    ) {
        byte[] pdf = service.downloadStatement(key, exp, sig);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE)
                .header("X-Content-Type-Options", "nosniff")
                .body(pdf);
    }

    @PostMapping("/notifications/send")
    public Map<String, Object> send(@RequestBody NotifyRequest body) {
        boolean sent = service.sendNotificationOnce(body.notificationKey(), body.recipientEmail(), body.subject());
        return Map.of("sent", sent, "outboxSize", service.getMailpitOutbox().size());
    }

    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ProblemDetail handleForbidden(SecurityException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
        pd.setTitle("Akses dokumen ditolak");
        return pd;
    }
}
