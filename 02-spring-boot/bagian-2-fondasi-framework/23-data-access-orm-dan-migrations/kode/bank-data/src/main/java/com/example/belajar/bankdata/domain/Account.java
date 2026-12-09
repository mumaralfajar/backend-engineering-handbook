// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java
package com.example.belajar.bankdata.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "accounts")
public class Account {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "account_number", length = 20, nullable = false, unique = true)
    private String accountNumber;

    @Column(name = "customer_id", nullable = false)
    private UUID customerId;

    @Column(name = "branch_id", nullable = false)
    private Long branchId;

    @Enumerated(EnumType.STRING)
    @Column(name = "product_type", length = 20, nullable = false)
    private AccountProductType productType;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency;

    @Column(name = "balance", precision = 19, scale = 2, nullable = false)
    private BigDecimal balance;

    @Column(name = "daily_transfer_limit", precision = 19, scale = 2, nullable = false)
    private BigDecimal dailyTransferLimit;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private AccountStatus status;

    @Column(name = "opened_at", nullable = false, updatable = false)
    private Instant openedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Account() {
    }

    public Account(
            String accountNumber,
            UUID customerId,
            Long branchId,
            AccountProductType productType,
            String currency,
            BigDecimal initialBalance,
            BigDecimal dailyTransferLimit,
            Instant now) {
        this.accountNumber = Objects.requireNonNull(accountNumber).trim();
        this.customerId = Objects.requireNonNull(customerId);
        this.branchId = Objects.requireNonNull(branchId);
        this.productType = Objects.requireNonNull(productType);
        this.currency = Objects.requireNonNull(currency).trim().toUpperCase();
        this.balance = normalizeMoney(initialBalance, "Saldo awal");
        this.dailyTransferLimit = normalizeMoney(dailyTransferLimit, "Batas transfer harian");
        this.status = AccountStatus.ACTIVE;
        this.openedAt = Objects.requireNonNull(now);
        this.updatedAt = now;
    }

    public void updateDailyTransferLimit(BigDecimal newLimit, Instant now) {
        this.dailyTransferLimit = normalizeMoney(newLimit, "Batas transfer harian");
        this.updatedAt = Objects.requireNonNull(now);
    }

    public void credit(BigDecimal amount, Instant now) {
        BigDecimal normalized = normalizeMoney(amount, "Nominal kredit");
        if (normalized.signum() <= 0) {
            throw new IllegalArgumentException("Nominal kredit harus lebih besar dari nol.");
        }
        this.balance = this.balance.add(normalized);
        this.updatedAt = Objects.requireNonNull(now);
    }

    public void freeze(Instant now) {
        this.status = AccountStatus.FROZEN;
        this.updatedAt = Objects.requireNonNull(now);
    }

    private static BigDecimal normalizeMoney(BigDecimal value, String fieldName) {
        Objects.requireNonNull(value, fieldName + " wajib diisi.");
        if (value.signum() < 0) {
            throw new IllegalArgumentException(fieldName + " tidak boleh negatif.");
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    public UUID getId() {
        return id;
    }

    public String getAccountNumber() {
        return accountNumber;
    }

    public UUID getCustomerId() {
        return customerId;
    }

    public Long getBranchId() {
        return branchId;
    }

    public AccountProductType getProductType() {
        return productType;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getBalance() {
        return balance;
    }

    public BigDecimal getDailyTransferLimit() {
        return dailyTransferLimit;
    }

    public AccountStatus getStatus() {
        return status;
    }

    public Instant getOpenedAt() {
        return openedAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClass(this) != Hibernate.getClass(o)) return false;
        Account other = (Account) o;
        // Lewat getter: bila other adalah proxy Hibernate, field id-nya kosong.
        return id != null && Objects.equals(id, other.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
