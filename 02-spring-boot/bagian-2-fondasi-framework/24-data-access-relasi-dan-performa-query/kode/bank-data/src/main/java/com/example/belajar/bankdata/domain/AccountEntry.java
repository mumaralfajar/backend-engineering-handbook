// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/AccountEntry.java
package com.example.belajar.bankdata.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.UuidGenerator;

// Mutasi hanya ditambah. Account sengaja tidak punya @OneToMany ke class ini:
// riwayat tumbuh tanpa batas, jadi selalu dibaca lewat query berhalaman.
@Entity
@Immutable
@Table(name = "account_entries")
public class AccountEntry {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false, updatable = false)
    private Account account;

    @Column(name = "posted_at", nullable = false, updatable = false)
    private Instant postedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "direction", length = 6, nullable = false, updatable = false)
    private EntryDirection direction;

    @Column(name = "amount", precision = 19, scale = 2, nullable = false, updatable = false)
    private BigDecimal amount;

    @Column(name = "description", length = 140, nullable = false, updatable = false)
    private String description;

    @Column(name = "reference_number", length = 30, nullable = false, updatable = false, unique = true)
    private String referenceNumber;

    protected AccountEntry() {
    }

    public AccountEntry(
            Account account,
            EntryDirection direction,
            BigDecimal amount,
            String description,
            String referenceNumber,
            Instant postedAt) {
        this.account = Objects.requireNonNull(account);
        this.direction = Objects.requireNonNull(direction);
        // UNNECESSARY: nominal berdesimal tiga adalah bug, bukan sesuatu yang boleh dibulatkan diam-diam.
        this.amount = Objects.requireNonNull(amount).setScale(2, RoundingMode.UNNECESSARY);
        if (this.amount.signum() <= 0) {
            throw new IllegalArgumentException("Nominal mutasi harus lebih besar dari nol.");
        }
        this.description = Objects.requireNonNull(description).trim();
        this.referenceNumber = Objects.requireNonNull(referenceNumber).trim();
        this.postedAt = Objects.requireNonNull(postedAt);
    }

    public UUID getId() {
        return id;
    }

    public Account getAccount() {
        return account;
    }

    public Instant getPostedAt() {
        return postedAt;
    }

    public EntryDirection getDirection() {
        return direction;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public String getDescription() {
        return description;
    }

    public String getReferenceNumber() {
        return referenceNumber;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        AccountEntry other = (AccountEntry) o;
        return id != null && Objects.equals(id, other.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
