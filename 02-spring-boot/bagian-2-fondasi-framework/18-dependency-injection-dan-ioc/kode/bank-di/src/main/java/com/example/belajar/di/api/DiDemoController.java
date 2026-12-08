// File: bank-di/src/main/java/com/example/belajar/di/api/DiDemoController.java
package com.example.belajar.di.api;

import com.example.belajar.di.config.AuditPolicy;
import com.example.belajar.di.gateway.PaymentChannel;
import com.example.belajar.di.lifecycle.BankCacheWarmup;
import com.example.belajar.di.notification.NotificationGateway;
import com.example.belajar.di.notification.NotificationGateway.NotificationReport;
import com.example.belajar.di.scope.TicketDispenser;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/di")
public class DiDemoController {

    private final NotificationGateway notificationGateway;
    private final TicketDispenser ticketDispenser;
    private final PaymentChannel paymentChannel;
    private final AuditPolicy auditPolicy;
    private final BankCacheWarmup warmup;

    public DiDemoController(
            NotificationGateway notificationGateway,
            TicketDispenser ticketDispenser,
            PaymentChannel paymentChannel,
            AuditPolicy auditPolicy,
            BankCacheWarmup warmup) {
        this.notificationGateway = notificationGateway;
        this.ticketDispenser = ticketDispenser;
        this.paymentChannel = paymentChannel;
        this.auditPolicy = auditPolicy;
        this.warmup = warmup;
    }

    @GetMapping("/notify")
    public NotificationReport previewNotification() {
        return notificationGateway.dispatchPreview("TRF-990-01", new BigDecimal("250000.00"));
    }

    @GetMapping("/tickets")
    public TicketPair issueTwoTickets() {
        UUID first = ticketDispenser.issueNewTicket();
        UUID second = ticketDispenser.issueNewTicket();
        return new TicketPair(first, second, !first.equals(second));
    }

    @GetMapping("/channel")
    public ChannelStatus channelInfo() {
        return new ChannelStatus(paymentChannel.channelMode(), auditPolicy.mode(), warmup.getState());
    }

    public record TicketPair(UUID first, UUID second, boolean distinctInstances) {
    }

    public record ChannelStatus(String channelMode, String auditMode, String warmupState) {
    }
}
