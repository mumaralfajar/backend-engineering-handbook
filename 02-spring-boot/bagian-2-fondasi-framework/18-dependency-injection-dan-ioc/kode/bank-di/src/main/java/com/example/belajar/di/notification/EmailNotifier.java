// File: bank-di/src/main/java/com/example/belajar/di/notification/EmailNotifier.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

@Service("emailNotifier")
@Primary
public class EmailNotifier implements TransferNotifier {

    @Override
    public String channelName() {
        return "email";
    }

    @Override
    public String sendReceipt(String refNumber, BigDecimal amount) {
        return "[EMAIL KENARI] " + refNumber + " sebesar Rp" + amount.toPlainString();
    }
}
