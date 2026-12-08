// File: bank-di/src/main/java/com/example/belajar/di/notification/NotificationGateway.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

@Service
public class NotificationGateway {

    private final TransferNotifier primaryNotifier;
    private final TransferNotifier secondaryNotifier;

    // Constructor injection dengan field final: @Primary terpilih otomatis, @Qualifier memilih bean spesifik.
    public NotificationGateway(
            TransferNotifier primaryNotifier,
            @Qualifier("smsNotifier") TransferNotifier secondaryNotifier) {
        this.primaryNotifier = primaryNotifier;
        this.secondaryNotifier = secondaryNotifier;
    }

    public NotificationReport dispatchPreview(String refNumber, BigDecimal amount) {
        return new NotificationReport(
                primaryNotifier.channelName(),
                primaryNotifier.sendReceipt(refNumber, amount),
                secondaryNotifier.channelName(),
                secondaryNotifier.sendReceipt(refNumber, amount)
        );
    }

    public record NotificationReport(
            String primaryChannel,
            String primaryReceipt,
            String secondaryChannel,
            String secondaryReceipt
    ) {
    }
}
