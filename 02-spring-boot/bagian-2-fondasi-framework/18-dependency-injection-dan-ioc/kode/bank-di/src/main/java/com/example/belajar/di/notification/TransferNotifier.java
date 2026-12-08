// File: bank-di/src/main/java/com/example/belajar/di/notification/TransferNotifier.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;

public interface TransferNotifier {
    String channelName();
    String sendReceipt(String refNumber, BigDecimal amount);
}
