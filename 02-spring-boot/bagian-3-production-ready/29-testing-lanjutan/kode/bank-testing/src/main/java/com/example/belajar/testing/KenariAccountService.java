package com.example.belajar.testing;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;

@Service
public class KenariAccountService {
    private final KenariAccountRepository repository;
    private final Clock clock;

    @Autowired
    public KenariAccountService(KenariAccountRepository repository) {
        this(repository, Clock.systemUTC());
    }

    public KenariAccountService(KenariAccountRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public boolean isValidLuhnAccount(String accountNumber) {
        if (accountNumber == null || !accountNumber.matches("\\d{10}")) {
            return false;
        }
        int sum = 0;
        boolean doubleDigit = false;
        for (int i = accountNumber.length() - 1; i >= 0; i--) {
            int digit = accountNumber.charAt(i) - '0';
            if (doubleDigit) {
                digit *= 2;
                if (digit > 9) {
                    digit -= 9;
                }
            }
            sum += digit;
            doubleDigit = !doubleDigit;
        }
        return sum % 10 == 0;
    }

    public KenariAccountRepository.AccountRecord openAccount(String accountNumber, String branchCode, long initialBalance) {
        if (!isValidLuhnAccount(accountNumber)) {
            throw new IllegalArgumentException("Nomor rekening gagal validasi Luhn BR-36");
        }
        return repository.save(new KenariAccountRepository.AccountRecord(
                accountNumber, branchCode, initialBalance, Instant.now(clock)
        ));
    }

    public Optional<KenariAccountRepository.AccountRecord> findAccount(String accountNumber) {
        if (!isValidLuhnAccount(accountNumber)) {
            throw new IllegalArgumentException("Format nomor rekening tidak valid");
        }
        return repository.findByAccountNumber(accountNumber);
    }
}
