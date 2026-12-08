// File: bank-di/src/main/java/com/example/belajar/di/notification/SmsNotifier.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service("smsNotifier")
public class SmsNotifier implements TransferNotifier {

    @Override
    public String channelName() {
        return "sms";
    }

    @Override
    public String sendReceipt(String refNumber, BigDecimal amount) {
        return "[SMS KENARI] " + refNumber + " Rp" + amount.toPlainString();
    }
}
