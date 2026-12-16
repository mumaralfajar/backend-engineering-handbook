package com.example.corebanking;

import com.example.corebanking.M3ArchitectureDomainService.AccountStatementRow;
import com.example.corebanking.M3ArchitectureDomainService.ModulithVerificationResult;
import com.example.corebanking.M3MicroRealtimePerfService.FraudAlert;
import com.example.corebanking.M3MicroRealtimePerfService.GraphQlAuditPayload;
import com.example.corebanking.M3MicroRealtimePerfService.HotBurstResult;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/m3")
public class M3Controller {
    private final M3ArchitectureDomainService domainService;
    private final M3MicroRealtimePerfService microRealtimeService;

    public M3Controller(
            M3ArchitectureDomainService domainService,
            M3MicroRealtimePerfService microRealtimeService
    ) {
        this.domainService = domainService;
        this.microRealtimeService = microRealtimeService;
    }

    public record DebitRequest(String accountNumber, BigDecimal amount, String note) {}
    public record GraphQlRequest(List<String> accountNumbers, int first, String after) {}
    public record ApprovalBroadcastRequest(String ticketId, String status) {}
    public record HotBurstRequest(int parallelCredits, BigDecimal amountPerCredit) {}

    @PostMapping("/accounts/debit")
    public AccountStatementRow debitAccount(@RequestBody DebitRequest req) {
        AccountStatementRow row = domainService.debitAggregateAndProject(req.accountNumber(), req.amount(), req.note());
        microRealtimeService.recordTransactionForCdcAndFraud(row.eventId(), req.accountNumber(), req.amount());
        return row;
    }

    @GetMapping("/statements/{accountNumber}")
    public List<AccountStatementRow> getStatements(@PathVariable String accountNumber) {
        return domainService.getStatementReadModel(accountNumber);
    }

    @GetMapping("/modulith/verify")
    public ModulithVerificationResult verifyModulith() {
        return domainService.verifyModuleBoundaries();
    }

    @PostMapping("/cdc/pause")
    public Map<String, String> pauseCdc() {
        microRealtimeService.pauseCdc();
        return Map.of("cdc", "PAUSED");
    }

    @PostMapping("/cdc/resume")
    public Map<String, Object> resumeCdc() {
        int flushed = microRealtimeService.resumeCdcAndFlush();
        return Map.of("cdc", "RUNNING", "flushedEvents", flushed);
    }

    @GetMapping("/fraud/alerts")
    public List<FraudAlert> listFraudAlerts() {
        return microRealtimeService.fraudAlerts();
    }

    @PostMapping("/graphql")
    public GraphQlAuditPayload queryGraphQl(
            @RequestHeader(value = "X-Role", defaultValue = "TELLER") String role,
            @RequestBody GraphQlRequest req
    ) {
        if (!"AUDITOR".equalsIgnoreCase(role) && !"SUPERVISOR".equalsIgnoreCase(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Akses GraphQL khusus AUDITOR atau SUPERVISOR");
        }
        return microRealtimeService.executeGraphQlAudit(req.accountNumbers(), req.first(), req.after());
    }

    @GetMapping(value = "/approvals/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamApprovals() {
        return microRealtimeService.subscribeApprovals();
    }

    @PostMapping("/approvals/broadcast")
    public Map<String, Object> broadcastApproval(@RequestBody ApprovalBroadcastRequest req) {
        return microRealtimeService.broadcastApproval(req.ticketId(), req.status());
    }

    @PostMapping("/perf/hot-account-burst")
    public HotBurstResult runHotBurst(@RequestBody HotBurstRequest req) throws Exception {
        return microRealtimeService.runHotAccountBurst(req.parallelCredits(), req.amountPerCredit());
    }
}
