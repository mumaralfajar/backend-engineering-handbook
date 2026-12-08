package com.example.belajar.latihan1;

import java.math.BigDecimal;
import java.time.Clock;
import org.springframework.stereotype.Service;

@Service
public class BalanceNoticeService {

    private final ReceiptFormatter formatter;
    private final Clock clock;

    public BalanceNoticeService(ReceiptFormatter formatter, Clock clock) {
        this.formatter = formatter;
        this.clock = clock;
    }

    public String createNotice(String accountNumber, BigDecimal balance) {
        return formatter.format(accountNumber, balance, clock.instant());
    }

    public interface ReceiptFormatter {
        String format(String accountNumber, BigDecimal balance, java.time.Instant timestampUtc);
    }
}
