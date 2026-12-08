// File: bank-config/src/main/java/com/example/belajar/configdemo/service/TransferQuoteService.java
package com.example.belajar.configdemo.service;

import com.example.belajar.configdemo.props.BankTransferProperties;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;

@Service
public class TransferQuoteService {

    private final BankTransferProperties transferProps;
    private final Clock clock;

    public TransferQuoteService(BankTransferProperties transferProps, Clock clock) {
        this.transferProps = transferProps;
        this.clock = clock;
    }

    public TransferQuote calculateQuote(BigDecimal amountIdr) {
        if (amountIdr.compareTo(transferProps.minTransferIdr()) < 0) {
            throw new IllegalArgumentException(
                    "Nominal transfer di bawah batas minimum: " + transferProps.minTransferIdr());
        }
        if (amountIdr.compareTo(transferProps.maxDailyLimitIdr()) > 0) {
            throw new IllegalArgumentException(
                    "Nominal transfer melebihi batas harian: " + transferProps.maxDailyLimitIdr());
        }

        BigDecimal fee = transferProps.fee().flatIdr().setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalDebit = amountIdr.setScale(2, RoundingMode.HALF_UP).add(fee);

        return new TransferQuote(
                transferProps.currency(),
                amountIdr.setScale(2, RoundingMode.HALF_UP),
                fee,
                totalDebit,
                Instant.now(clock)
        );
    }

    public record TransferQuote(
            String currency,
            BigDecimal principalIdr,
            BigDecimal feeIdr,
            BigDecimal totalDebitIdr,
            Instant quotedAtUtc
    ) {
    }
}
