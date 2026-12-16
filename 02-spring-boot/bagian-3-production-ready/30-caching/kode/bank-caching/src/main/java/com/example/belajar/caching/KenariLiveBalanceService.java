package com.example.belajar.caching;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class KenariLiveBalanceService {
    private final Map<String, Long> balances = new ConcurrentHashMap<>(Map.of(
            "9010000017", 10_000_000L,
            "9020000015", 25_000_000L
    ));

    public long getLiveBalance(String accountNumber) {
        Long balance = balances.get(accountNumber);
        if (balance == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + accountNumber);
        }
        return balance;
    }

    public void setBalanceForTest(String accountNumber, long newBalance) {
        balances.put(accountNumber, newBalance);
    }
}
