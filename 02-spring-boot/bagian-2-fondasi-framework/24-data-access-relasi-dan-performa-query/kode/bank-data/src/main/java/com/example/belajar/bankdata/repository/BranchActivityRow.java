// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/BranchActivityRow.java
package com.example.belajar.bankdata.repository;

import java.math.BigDecimal;

// Dipetakan dari nama kolom: account_number mengisi accountNumber.
public record BranchActivityRow(
        String accountNumber,
        String customerName,
        long entryCount,
        BigDecimal totalCredit,
        BigDecimal totalDebit,
        long branchEntryCount) {
}
