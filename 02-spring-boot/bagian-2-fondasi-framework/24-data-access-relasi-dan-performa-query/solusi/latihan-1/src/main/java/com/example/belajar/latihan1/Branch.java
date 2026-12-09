// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/Branch.java
package com.example.belajar.latihan1;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import org.hibernate.Hibernate;

@Entity
@Table(name = "branches")
public class Branch {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "branch_seq")
    @SequenceGenerator(name = "branch_seq", sequenceName = "branch_seq", allocationSize = 50)
    private Long id;

    @Column(name = "code", length = 16, nullable = false, unique = true)
    private String code;

    @Column(name = "name", length = 120, nullable = false)
    private String name;

    // Sisi inverse. Petugas tidak hidup tanpa cabangnya, jadi cascade dan orphanRemoval ikut induk.
    @OneToMany(mappedBy = "branch", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Officer> officers = new ArrayList<>();

    protected Branch() {
    }

    public Branch(String code, String name) {
        this.code = Objects.requireNonNull(code).trim().toUpperCase();
        this.name = Objects.requireNonNull(name).trim();
    }

    // Satu-satunya jalan menambah petugas: kedua sisi relasi diisi bersamaan.
    public Officer addOfficer(String fullName) {
        Officer officer = new Officer(this, fullName);
        officers.add(officer);
        return officer;
    }

    public void removeOfficer(Officer officer) {
        officers.remove(officer);
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public List<Officer> getOfficers() {
        return Collections.unmodifiableList(officers);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return id != null && Objects.equals(id, ((Branch) o).getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
