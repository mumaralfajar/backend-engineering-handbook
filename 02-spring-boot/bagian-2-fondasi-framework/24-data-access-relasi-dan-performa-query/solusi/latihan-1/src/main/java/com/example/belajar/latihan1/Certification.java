// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/Certification.java
package com.example.belajar.latihan1;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Objects;
import org.hibernate.Hibernate;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "certifications")
public class Certification {

    @Id
    @Column(name = "code", length = 30, nullable = false, updatable = false)
    private String code;

    @Column(name = "name", length = 80, nullable = false)
    private String name;

    protected Certification() {
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return Objects.equals(getCode(), ((Certification) o).getCode());
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(getCode());
    }
}
