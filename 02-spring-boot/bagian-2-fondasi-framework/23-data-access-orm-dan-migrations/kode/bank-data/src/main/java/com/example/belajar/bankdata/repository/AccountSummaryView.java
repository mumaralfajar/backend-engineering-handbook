// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountSummaryView.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.AccountStatus;
import java.math.BigDecimal;
import java.util.UUID;

public record AccountSummaryView(
        UUID id,
        String accountNumber,
        AccountProductType productType,
        BigDecimal balance,
        BigDecimal dailyTransferLimit,
        AccountStatus status) {
}
