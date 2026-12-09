// File: solusi/latihan-3/src/main/java/com/example/belajar/latihan3/AtmTransaction.java
package com.example.belajar.latihan3;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Immutable
@Table(name = "atm_transactions")
public class AtmTransaction {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "terminal_id", length = 20, nullable = false)
    private String terminalId;

    @Column(name = "reference_number", length = 30, nullable = false, unique = true)
    private String referenceNumber;

    @Column(name = "amount", precision = 19, scale = 2, nullable = false)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 10, nullable = false)
    private AtmStatus status;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected AtmTransaction() {
    }

    public UUID getId() {
        return id;
    }

    public String getTerminalId() {
        return terminalId;
    }

    public String getReferenceNumber() {
        return referenceNumber;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public AtmStatus getStatus() {
        return status;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return id != null && Objects.equals(id, ((AtmTransaction) o).getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
