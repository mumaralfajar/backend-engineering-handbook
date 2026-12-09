// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/Collateral.java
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
@Table(name = "collaterals")
public class Collateral {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "description", length = 140, nullable = false)
    private String description;

    protected Collateral() {
    }

    public UUID getId() {
        return id;
    }

    public String getDescription() {
        return description;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return id != null && Objects.equals(id, ((Collateral) o).getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
