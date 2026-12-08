package com.example.belajar.pipeline.domain;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    // Berjalan di thread lain; correlationId sampai ke sini lewat MdcTaskDecorator.
    @Async
    public void sendReceipt(String referenceId) {
        log.atInfo().addKeyValue("referenceId", referenceId).log("Bukti transfer dikirim (simulasi)");
    }
}
