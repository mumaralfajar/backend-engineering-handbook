// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/AccountResponse.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.AccountStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record AccountResponse(
        UUID id,
        String accountNumber,
        UUID customerId,
        Long branchId,
        AccountProductType productType,
        String currency,
        BigDecimal balance,
        BigDecimal dailyTransferLimit,
        AccountStatus status,
        Instant openedAt,
        Instant updatedAt) {

    public static AccountResponse from(Account account) {
        return new AccountResponse(
                account.getId(),
                account.getAccountNumber(),
                // getId() pada proxy lazy tidak memicu SELECT.
                account.getCustomer().getId(),
                account.getBranch().getId(),
                account.getProductType(),
                account.getCurrency(),
                account.getBalance(),
                account.getDailyTransferLimit(),
                account.getStatus(),
                account.getOpenedAt(),
                account.getUpdatedAt());
    }
}
