package com.example.belajar.modulith.account.internal;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

@Component
public class AccountLedgerStore {
    private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>();

    public AccountLedgerStore() {
        balances.put("9010000017", new BigDecimal("10000000"));
        balances.put("9020000015", new BigDecimal("2500000"));
    }

    public BigDecimal findBalance(String accountNumber) {
        BigDecimal balance = balances.get(accountNumber);
        if (balance == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + accountNumber);
        }
        return balance;
    }

    public BigDecimal debit(String accountNumber, BigDecimal amount) {
        BigDecimal current = findBalance(accountNumber);
        if (current.compareTo(amount) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
        }
        BigDecimal updated = current.subtract(amount);
        balances.put(accountNumber, updated);
        return updated;
    }

    public BigDecimal credit(String accountNumber, BigDecimal amount) {
        BigDecimal current = findBalance(accountNumber);
        BigDecimal updated = current.add(amount);
        balances.put(accountNumber, updated);
        return updated;
    }
}
