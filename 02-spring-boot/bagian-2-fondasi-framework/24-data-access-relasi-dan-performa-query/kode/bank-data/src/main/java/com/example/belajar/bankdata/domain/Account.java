// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java
package com.example.belajar.bankdata.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Collections;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.BatchSize;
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

    // Default @ManyToOne adalah EAGER, jadi LAZY harus ditulis.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "branch_id", nullable = false)
    private Branch branch;

    // Sisi pemilik: hanya perubahan pada Set ini yang ditulis ke account_services.
    @ManyToMany
    @JoinTable(
            name = "account_services",
            joinColumns = @JoinColumn(name = "account_id"),
            inverseJoinColumns = @JoinColumn(name = "service_code"))
    @BatchSize(size = 50)
    private Set<DigitalService> services = new HashSet<>();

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
            Customer customer,
            Branch branch,
            AccountProductType productType,
            String currency,
            BigDecimal initialBalance,
            BigDecimal dailyTransferLimit,
            Instant now) {
        this.accountNumber = Objects.requireNonNull(accountNumber).trim();
        this.customer = Objects.requireNonNull(customer);
        this.branch = Objects.requireNonNull(branch);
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

    public void activateService(DigitalService service) {
        services.add(Objects.requireNonNull(service));
    }

    public void deactivateService(DigitalService service) {
        services.remove(Objects.requireNonNull(service));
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

    public Customer getCustomer() {
        return customer;
    }

    public Branch getBranch() {
        return branch;
    }

    public Set<DigitalService> getServices() {
        // Perubahan harus lewat activateService/deactivateService.
        return Collections.unmodifiableSet(services);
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
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        Account other = (Account) o;
        // Lewat getter: bila other adalah proxy Hibernate, field id-nya kosong.
        return id != null && Objects.equals(id, other.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
