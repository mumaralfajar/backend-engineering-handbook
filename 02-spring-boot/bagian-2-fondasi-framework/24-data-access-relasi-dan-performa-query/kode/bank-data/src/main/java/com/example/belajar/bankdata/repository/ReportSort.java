// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/ReportSort.java
package com.example.belajar.bankdata.repository;

import java.util.Arrays;
import java.util.Optional;

// Allow-list kolom pengurutan. Nama kolom tidak bisa dikirim sebagai parameter JDBC.
public enum ReportSort {
    ACCOUNT_NUMBER("accountNumber", "a.account_number"),
    ENTRY_COUNT("entryCount", "entry_count"),
    TOTAL_CREDIT("totalCredit", "total_credit"),
    TOTAL_DEBIT("totalDebit", "total_debit");

    private final String apiName;
    private final String column;

    ReportSort(String apiName, String column) {
        this.apiName = apiName;
        this.column = column;
    }

    String column() {
        return column;
    }

    public static Optional<ReportSort> fromApiName(String value) {
        return Arrays.stream(values()).filter(sort -> sort.apiName.equals(value)).findFirst();
    }
}
