// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/EntryView.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.EntryDirection;
import java.math.BigDecimal;
import java.time.Instant;

public record EntryView(
        Instant postedAt,
        EntryDirection direction,
        BigDecimal amount,
        String description,
        String referenceNumber) {
}
