package com.example.belajar.arch;

import java.math.BigDecimal;

public class WithdrawCashUseCase {
    private static final BigDecimal MIN_BALANCE = new BigDecimal("50000.00");
    private final PostingPorts.LedgerAccountPort ledgerPort;

    public WithdrawCashUseCase(PostingPorts.LedgerAccountPort ledgerPort) {
        this.ledgerPort = ledgerPort;
    }

    public PostingPorts.WithdrawOutcome execute(PostingPorts.WithdrawCommand cmd) {
        BigDecimal current = ledgerPort.getBalance(cmd.accountNumber());
        BigDecimal next = current.subtract(cmd.amount());
        if (next.compareTo(MIN_BALANCE) < 0) {
            return new PostingPorts.WithdrawOutcome(false, "51", current);
        }
        ledgerPort.saveBalance(cmd.accountNumber(), next);
        return new PostingPorts.WithdrawOutcome(true, "00", next);
    }
}
