// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/Officer.java
package com.example.belajar.latihan1;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.Collections;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "officers")
public class Officer {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    // Sisi pemilik relasi. @ManyToOne bawaannya EAGER, jadi LAZY ditulis eksplisit.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "branch_id", nullable = false)
    private Branch branch;

    @Column(name = "full_name", length = 150, nullable = false)
    private String fullName;

    // Set, bukan List: melepas satu elemen menghapus satu baris penghubung.
    @ManyToMany
    @JoinTable(
            name = "officer_certifications",
            joinColumns = @JoinColumn(name = "officer_id"),
            inverseJoinColumns = @JoinColumn(name = "certification_code"))
    private Set<Certification> certifications = new HashSet<>();

    protected Officer() {
    }

    // Package-private: dibuat lewat Branch.addOfficer.
    Officer(Branch branch, String fullName) {
        this.branch = Objects.requireNonNull(branch);
        this.fullName = Objects.requireNonNull(fullName).trim();
    }

    public void moveTo(Branch newBranch) {
        this.branch = Objects.requireNonNull(newBranch);
    }

    public void certify(Certification certification) {
        certifications.add(Objects.requireNonNull(certification));
    }

    public void revoke(Certification certification) {
        certifications.remove(Objects.requireNonNull(certification));
    }

    public UUID getId() {
        return id;
    }

    public Branch getBranch() {
        return branch;
    }

    public String getFullName() {
        return fullName;
    }

    public Set<Certification> getCertifications() {
        return Collections.unmodifiableSet(certifications);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        return id != null && Objects.equals(id, ((Officer) o).getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
