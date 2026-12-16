package com.example.belajar.micro;

import com.example.belajar.micro.BiFastTransferSagaService.OutboxEvent;
import com.example.belajar.micro.BiFastTransferSagaService.SagaCommand;
import com.example.belajar.micro.BiFastTransferSagaService.SagaResult;
import com.example.belajar.micro.GatewayRoutePolicy.ResolvedRoute;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/micro")
public class MicroController {
    private final BiFastTransferSagaService sagaService;
    private final GatewayRoutePolicy gatewayPolicy;

    public MicroController(BiFastTransferSagaService sagaService, GatewayRoutePolicy gatewayPolicy) {
        this.sagaService = sagaService;
        this.gatewayPolicy = gatewayPolicy;
    }

    public record BiFastRequest(String accountNumber, String targetBankCode, BigDecimal amount, boolean simulateFailure) {
    }

    @PostMapping("/saga/bifast")
    public SagaResult triggerBiFast(
            @RequestHeader(value = "X-Trace-Id", required = false) String traceId,
            @RequestBody BiFastRequest req
    ) {
        return sagaService.executeBiFastSaga(
                new SagaCommand(req.accountNumber(), req.targetBankCode(), req.amount(), req.simulateFailure(), traceId)
        );
    }

    @GetMapping("/outbox")
    public List<OutboxEvent> listOutbox() {
        return sagaService.outboxEvents();
    }

    @GetMapping("/gateway/resolve")
    public ResolvedRoute resolveRoute(
            @RequestParam String path,
            @RequestHeader(value = "X-Trace-Id", required = false) String traceId
    ) {
        return gatewayPolicy.resolve(path, traceId);
    }
}
