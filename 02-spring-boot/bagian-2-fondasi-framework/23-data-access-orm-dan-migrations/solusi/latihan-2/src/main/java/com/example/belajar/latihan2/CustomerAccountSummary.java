// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/CustomerAccountSummary.java
package com.example.belajar.latihan2;

import java.math.BigDecimal;
import java.util.UUID;

public record CustomerAccountSummary(
        UUID id,
        String accountNumber,
        BigDecimal balance,
        String status) {
}
