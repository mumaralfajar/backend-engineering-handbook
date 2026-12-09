// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/Loan.java
package com.example.belajar.latihan2;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.Collections;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "loans")
public class Loan {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "loan_number", length = 20, nullable = false, unique = true)
    private String loanNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "borrower_id", nullable = false)
    private Borrower borrower;

    @Column(name = "principal", precision = 19, scale = 2, nullable = false)
    private BigDecimal principal;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private LoanStatus status;

    // Hanya dibaca. Koleksi ini tidak boleh di-join fetch bersama halaman, jadi dimuat berkelompok.
    @OneToMany
    @JoinColumn(name = "loan_id", insertable = false, updatable = false)
    @BatchSize(size = 20)
    private Set<Collateral> collaterals = new HashSet<>();

    protected Loan() {
    }

    public UUID getId() {
        return id;
    }

    public String getLoanNumber() {
        return loanNumber;
    }

    public Borrower getBorrower() {
        return borrower;
    }

    public BigDecimal getPrincipal() {
        return principal;
    }

    public LoanStatus getStatus() {
        return status;
    }

    public Set<Collateral> getCollaterals() {
        return Collections.unmodifiableSet(collaterals);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return id != null && Objects.equals(id, ((Loan) o).getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
