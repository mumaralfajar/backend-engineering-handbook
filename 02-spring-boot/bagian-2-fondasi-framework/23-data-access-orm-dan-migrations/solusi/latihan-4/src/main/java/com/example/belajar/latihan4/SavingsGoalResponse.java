// File: solusi/latihan-4/src/main/java/com/example/belajar/latihan4/SavingsGoalResponse.java
package com.example.belajar.latihan4;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record SavingsGoalResponse(
        UUID id,
        String accountNumber,
        BigDecimal targetAmount,
        BigDecimal dailyAutoDebit,
        Instant updatedAt) {

    static SavingsGoalResponse from(SavingsGoal goal) {
        return new SavingsGoalResponse(
                goal.getId(),
                goal.getAccountNumber(),
                goal.getTargetAmount(),
                goal.getDailyAutoDebit(),
                goal.getUpdatedAt());
    }
}
