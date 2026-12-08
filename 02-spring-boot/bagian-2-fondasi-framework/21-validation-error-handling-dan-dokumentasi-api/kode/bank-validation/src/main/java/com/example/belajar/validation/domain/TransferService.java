// File: bank-validation/src/main/java/com/example/belajar/validation/domain/TransferService.java
package com.example.belajar.validation.domain;

import com.example.belajar.validation.dto.TransferDtos.AccountSummaryResponse;
import com.example.belajar.validation.dto.TransferDtos.TransferRequest;
import com.example.belajar.validation.dto.TransferDtos.TransferResponse;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

@Service
public class TransferService {

    private final Clock clock;
    private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>(Map.of(
            "KN-01000001", new BigDecimal("25000000.00"),
            "KN-02000002", new BigDecimal("7500000.00"),
            "KN-03000003", new BigDecimal("500000.00")
    ));
    private final Set<String> processedReferences = ConcurrentHashMap.newKeySet();

    public TransferService(Clock clock) {
        this.clock = clock;
    }

    public synchronized TransferResponse executeTransfer(TransferRequest request) {
        String source = request.sourceAccount().trim().toUpperCase();
        String target = request.targetAccount().trim().toUpperCase();
        String ref = request.referenceId().trim().toUpperCase();

        BigDecimal sourceBalance = balances.get(source);
        if (sourceBalance == null) {
            throw new AccountNotFoundException(source);
        }
        if (!balances.containsKey(target)) {
            throw new AccountNotFoundException(target);
        }
        if (!processedReferences.add(ref)) {
            throw new DuplicateReferenceException(ref);
        }
        if (sourceBalance.compareTo(request.amountIdr()) < 0) {
            processedReferences.remove(ref);
            throw new InsufficientBalanceException(source);
        }

        BigDecimal nextSource = sourceBalance.subtract(request.amountIdr());
        balances.put(source, nextSource);
        balances.computeIfPresent(target, (_, current) -> current.add(request.amountIdr()));

        return new TransferResponse(
                ref,
                source,
                target,
                request.amountIdr(),
                nextSource,
                Instant.now(clock));
    }

    public AccountSummaryResponse getAccount(String accountNumber) {
        String key = accountNumber.trim().toUpperCase();
        BigDecimal balance = balances.get(key);
        if (balance == null) {
            throw new AccountNotFoundException(key);
        }
        return new AccountSummaryResponse(key, balance, "IDR");
    }
}
