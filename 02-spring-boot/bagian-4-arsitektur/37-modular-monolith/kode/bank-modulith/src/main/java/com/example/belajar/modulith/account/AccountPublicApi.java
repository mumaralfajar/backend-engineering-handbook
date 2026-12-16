package com.example.belajar.modulith.account;

import com.example.belajar.modulith.account.internal.AccountLedgerStore;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class AccountPublicApi {
    private final AccountLedgerStore ledgerStore;

    public AccountPublicApi(AccountLedgerStore ledgerStore) {
        this.ledgerStore = ledgerStore;
    }

    public BigDecimal getBalance(String accountNumber) {
        return ledgerStore.findBalance(accountNumber);
    }

    public BigDecimal postTransfer(String fromAccount, String toAccount, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal transfer harus lebih dari nol");
        }
        BigDecimal newSourceBalance = ledgerStore.debit(fromAccount, amount);
        ledgerStore.credit(toAccount, amount);
        return newSourceBalance;
    }
}
