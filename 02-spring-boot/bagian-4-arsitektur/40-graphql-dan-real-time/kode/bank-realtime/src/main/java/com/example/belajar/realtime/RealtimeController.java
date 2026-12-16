package com.example.belajar.realtime;

import com.example.belajar.realtime.AuditGraphQlService.AccountAuditView;
import com.example.belajar.realtime.SupervisorStreamService.ApprovalNotification;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/realtime")
public class RealtimeController {
    private final AuditGraphQlService graphQlService;
    private final SupervisorStreamService streamService;

    public RealtimeController(AuditGraphQlService graphQlService, SupervisorStreamService streamService) {
        this.graphQlService = graphQlService;
        this.streamService = streamService;
    }

    public record GraphQlAuditRequest(List<String> accountNumbers, int first, String after) {
    }

    public record GraphQlAuditResponse(List<AccountAuditView> accounts, int dbQueryCount) {
    }

    public record PublishApprovalRequest(String ticketId, String branchCode, String status) {
    }

    @PostMapping("/graphql")
    public GraphQlAuditResponse executeAuditGraphQl(
            @RequestHeader(value = "X-Role", defaultValue = "TELLER") String role,
            @RequestBody GraphQlAuditRequest req
    ) {
        if (!"AUDITOR".equalsIgnoreCase(role) && !"SUPERVISOR".equalsIgnoreCase(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya role AUDITOR atau SUPERVISOR yang diizinkan");
        }
        AtomicInteger counter = new AtomicInteger(0);
        List<AccountAuditView> views = graphQlService.queryAuditBatch(req.accountNumbers(), req.first(), req.after(), counter);
        return new GraphQlAuditResponse(views, counter.get());
    }

    @GetMapping(value = "/approvals/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamApprovals() {
        return streamService.subscribe();
    }

    @PostMapping("/approvals/publish")
    public ApprovalNotification publishApproval(@RequestBody PublishApprovalRequest req) {
        return streamService.broadcast(req.ticketId(), req.branchCode(), req.status());
    }
}
