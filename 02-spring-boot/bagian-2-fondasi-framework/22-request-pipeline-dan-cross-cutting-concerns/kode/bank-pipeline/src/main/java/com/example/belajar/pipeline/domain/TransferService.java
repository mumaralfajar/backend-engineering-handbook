package com.example.belajar.pipeline.domain;

import com.example.belajar.pipeline.audit.Audited;
import com.example.belajar.pipeline.domain.TransferDtos.TransferReceipt;
import com.example.belajar.pipeline.domain.TransferDtos.TransferRequest;
import java.math.BigDecimal;
import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class TransferService {

    private static final Logger log = LoggerFactory.getLogger(TransferService.class);

    // Saldo di memori hanya untuk contoh; persistence dan locking dibahas modul 23-25.
    private final Map<String, BigDecimal> balances = new HashMap<>(Map.of(
            "9010000017", new BigDecimal("5000000.00"),
            "9020000015", new BigDecimal("750000.00")));
    private final ReentrantLock lock = new ReentrantLock();
    private final NotificationService notificationService;
    private final Clock clock;

    public TransferService(NotificationService notificationService, Clock clock) {
        this.notificationService = notificationService;
        this.clock = clock;
    }

    @Audited("TRANSFER")
    public TransferReceipt transfer(TransferRequest request) {
        log.debug("pipeline: service");
        lock.lock();
        try {
            BigDecimal source = balances.getOrDefault(request.sourceAccount(), BigDecimal.ZERO);
            if (source.compareTo(request.amountIdr()) < 0) {
                throw new InsufficientBalanceException();
            }
            balances.put(request.sourceAccount(), source.subtract(request.amountIdr()));
            balances.merge(request.targetAccount(), request.amountIdr(), BigDecimal::add);
        } finally {
            lock.unlock();
        }
        // Nomor rekening tidak dicatat; referenceId sudah cukup untuk menelusuri.
        log.atInfo().addKeyValue("referenceId", request.referenceId()).log("Transfer dibukukan");
        notificationService.sendReceipt(request.referenceId());
        return new TransferReceipt(request.referenceId(), request.amountIdr(), clock.instant());
    }
}
