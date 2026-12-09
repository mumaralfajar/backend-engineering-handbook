// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/DigitalService.java
package com.example.belajar.bankdata.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Objects;
import org.hibernate.Hibernate;
import org.hibernate.annotations.Immutable;

// Data referensi: diisi lewat SQL, tidak diubah aplikasi.
@Entity
@Immutable
@Table(name = "digital_services")
public class DigitalService {

    @Id
    @Column(name = "code", length = 30, nullable = false, updatable = false)
    private String code;

    @Column(name = "name", length = 80, nullable = false)
    private String name;

    protected DigitalService() {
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
        // Natural key: selalu terisi dan tidak pernah berubah.
        return Objects.equals(getCode(), ((DigitalService) o).getCode());
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(getCode());
    }
}
