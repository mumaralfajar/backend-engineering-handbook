// File: solusi/latihan-4/src/main/java/com/example/belajar/latihan4/SavingsGoal.java
package com.example.belajar.latihan4;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "savings_goals")
public class SavingsGoal {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "account_number", length = 20, nullable = false, unique = true)
    private String accountNumber;

    @Column(name = "target_amount", precision = 19, scale = 2, nullable = false)
    private BigDecimal targetAmount;

    @Column(name = "daily_auto_debit", precision = 19, scale = 2, nullable = false)
    private BigDecimal dailyAutoDebit;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SavingsGoal() {
    }

    public SavingsGoal(String accountNumber, BigDecimal targetAmount, BigDecimal dailyAutoDebit, Instant updatedAt) {
        this.accountNumber = accountNumber.trim();
        this.targetAmount = Objects.requireNonNull(targetAmount).setScale(2, RoundingMode.HALF_UP);
        this.dailyAutoDebit = Objects.requireNonNull(dailyAutoDebit).setScale(2, RoundingMode.HALF_UP);
        this.updatedAt = Objects.requireNonNull(updatedAt);
    }

    public void updateDailyAutoDebit(BigDecimal newAmount, Instant now) {
        this.dailyAutoDebit = Objects.requireNonNull(newAmount).setScale(2, RoundingMode.HALF_UP);
        this.updatedAt = Objects.requireNonNull(now);
    }

    public UUID getId() {
        return id;
    }

    public String getAccountNumber() {
        return accountNumber;
    }

    public BigDecimal getTargetAmount() {
        return targetAmount;
    }

    public BigDecimal getDailyAutoDebit() {
        return dailyAutoDebit;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
