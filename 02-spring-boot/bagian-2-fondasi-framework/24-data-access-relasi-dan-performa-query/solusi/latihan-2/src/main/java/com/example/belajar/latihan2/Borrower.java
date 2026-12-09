// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/Borrower.java
package com.example.belajar.latihan2;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "borrowers")
public class Borrower {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "cif_number", length = 20, nullable = false, unique = true)
    private String cifNumber;

    @Column(name = "full_name", length = 150, nullable = false)
    private String fullName;

    protected Borrower() {
    }

    public UUID getId() {
        return id;
    }

    public String getCifNumber() {
        return cifNumber;
    }

    public String getFullName() {
        return fullName;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return id != null && Objects.equals(id, ((Borrower) o).getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
