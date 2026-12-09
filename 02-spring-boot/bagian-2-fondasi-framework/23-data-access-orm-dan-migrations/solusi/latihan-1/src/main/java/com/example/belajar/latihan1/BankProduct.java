// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/BankProduct.java
package com.example.belajar.latihan1;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "bank_products")
public class BankProduct {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "bank_product_seq")
    @SequenceGenerator(name = "bank_product_seq", sequenceName = "bank_products_seq", allocationSize = 50)
    private Long id;

    @Column(name = "code", length = 24, nullable = false, unique = true)
    private String code;

    @Column(name = "name", length = 120, nullable = false)
    private String name;

    @Column(name = "min_opening_deposit", precision = 19, scale = 2, nullable = false)
    private BigDecimal minOpeningDeposit;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected BankProduct() {
    }

    public BankProduct(String code, String name, BigDecimal minOpeningDeposit, Instant createdAt) {
        this.code = code.trim().toUpperCase();
        this.name = name.trim();
        this.minOpeningDeposit = Objects.requireNonNull(minOpeningDeposit).setScale(2, RoundingMode.HALF_UP);
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public BigDecimal getMinOpeningDeposit() {
        return minOpeningDeposit;
    }
}
