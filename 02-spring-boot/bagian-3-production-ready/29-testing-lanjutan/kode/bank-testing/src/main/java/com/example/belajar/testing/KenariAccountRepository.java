package com.example.belajar.testing;

import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Repository
public class KenariAccountRepository {
    public record AccountRecord(String accountNumber, String branchCode, long balance, Instant openedAt) {}

    private final Map<String, AccountRecord> accounts = new ConcurrentHashMap<>(Map.of(
            "9010000017", new AccountRecord("9010000017", "901", 10_000_000L, Instant.parse("2026-01-10T02:00:00Z")),
            "9020000015", new AccountRecord("9020000015", "902", 25_000_000L, Instant.parse("2026-01-10T02:00:00Z"))
    ));

    public AccountRecord save(AccountRecord record) {
        accounts.put(record.accountNumber(), record);
        return record;
    }

    public Optional<AccountRecord> findByAccountNumber(String accountNumber) {
        return Optional.ofNullable(accounts.get(accountNumber));
    }
}
