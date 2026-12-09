// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/CustomerAccount.java
package com.example.belajar.latihan2;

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
@Table(name = "customer_accounts")
public class CustomerAccount {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "account_number", length = 20, nullable = false, unique = true)
    private String accountNumber;

    @Column(name = "customer_cif", length = 20, nullable = false)
    private String customerCif;

    @Column(name = "segment", length = 20, nullable = false)
    private String segment;

    @Column(name = "balance", precision = 19, scale = 2, nullable = false)
    private BigDecimal balance;

    @Column(name = "status", length = 20, nullable = false)
    private String status;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected CustomerAccount() {
    }

    public CustomerAccount(String accountNumber, String customerCif, String segment, BigDecimal balance, String status, Instant updatedAt) {
        this.accountNumber = accountNumber.trim();
        this.customerCif = customerCif.trim().toUpperCase();
        this.segment = segment.trim().toUpperCase();
        this.balance = Objects.requireNonNull(balance).setScale(2, RoundingMode.HALF_UP);
        this.status = status.trim().toUpperCase();
        this.updatedAt = Objects.requireNonNull(updatedAt);
    }

    public UUID getId() {
        return id;
    }

    public String getAccountNumber() {
        return accountNumber;
    }

    public String getStatus() {
        return status;
    }
}
