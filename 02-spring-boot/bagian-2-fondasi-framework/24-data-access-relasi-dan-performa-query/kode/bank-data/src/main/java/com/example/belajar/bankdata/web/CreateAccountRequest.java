// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/CreateAccountRequest.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.domain.AccountProductType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import java.util.UUID;

public record CreateAccountRequest(
        // Ikut menjadi path di header Location, jadi hanya digit yang diterima.
        @NotNull @Pattern(regexp = "[0-9]{6,20}") String accountNumber,
        @NotNull UUID customerId,
        @NotNull Long branchId,
        @NotNull AccountProductType productType,
        @NotNull @Money BigDecimal initialBalance,
        @NotNull @Money BigDecimal dailyTransferLimit) {
}
