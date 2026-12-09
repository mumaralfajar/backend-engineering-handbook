// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/Beneficiary.java
package com.example.belajar.latihan1;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "beneficiaries")
public class Beneficiary {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "account_number", length = 20, nullable = false)
    private String accountNumber;

    @Column(name = "bank_code", length = 10, nullable = false)
    private String bankCode;

    @Column(name = "holder_name", length = 120, nullable = false)
    private String holderName;

    @Column(name = "alias", length = 80)
    private String alias;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Beneficiary() {
    }

    public Beneficiary(String accountNumber, String bankCode, String holderName, String alias, Instant createdAt) {
        this.accountNumber = accountNumber.trim();
        this.bankCode = bankCode.trim().toUpperCase();
        this.holderName = holderName.trim();
        this.alias = alias;
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public UUID getId() {
        return id;
    }
}
