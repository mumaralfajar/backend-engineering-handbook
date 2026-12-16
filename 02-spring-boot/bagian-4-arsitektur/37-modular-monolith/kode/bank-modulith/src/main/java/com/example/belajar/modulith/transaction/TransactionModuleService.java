package com.example.belajar.modulith.transaction;

import com.example.belajar.modulith.account.AccountPublicApi;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Service
@RestController
@RequestMapping("/api/modulith")
public class TransactionModuleService {
    private final AccountPublicApi accountApi;
    private final ApplicationEventPublisher eventPublisher;
    private final List<TransferPostedEvent> publishedEvents = new CopyOnWriteArrayList<>();

    public TransactionModuleService(AccountPublicApi accountApi, ApplicationEventPublisher eventPublisher) {
        this.accountApi = accountApi;
        this.eventPublisher = eventPublisher;
    }

    public record TransferRequest(String fromAccount, String toAccount, BigDecimal amount) {
    }

    public record TransferPostedEvent(String fromAccount, String toAccount, BigDecimal amount, Instant occurredAt) {
    }

    public record TransferResult(BigDecimal remainingSourceBalance, int totalPublishedEvents) {
    }

    @PostMapping("/transfers")
    public TransferResult executeTransfer(@RequestBody TransferRequest req) {
        BigDecimal remaining = accountApi.postTransfer(req.fromAccount(), req.toAccount(), req.amount());
        eventPublisher.publishEvent(new TransferPostedEvent(req.fromAccount(), req.toAccount(), req.amount(), Instant.now()));
        return new TransferResult(remaining, publishedEvents.size());
    }

    @EventListener
    public void onTransferPosted(TransferPostedEvent event) {
        publishedEvents.add(event);
    }

    public List<TransferPostedEvent> publishedEvents() {
        return List.copyOf(publishedEvents);
    }
}
