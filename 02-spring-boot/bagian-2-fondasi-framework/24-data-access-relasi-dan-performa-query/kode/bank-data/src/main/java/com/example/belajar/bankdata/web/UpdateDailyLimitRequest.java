// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/UpdateDailyLimitRequest.java
package com.example.belajar.bankdata.web;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record UpdateDailyLimitRequest(@NotNull @Money BigDecimal dailyTransferLimit) {
}
