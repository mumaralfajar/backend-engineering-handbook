// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/CustomerContact.java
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
import java.util.Objects;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "customer_contacts")
public class CustomerContact {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    // Sisi pemilik: kolom customer_id diisi dari field ini.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false, updatable = false)
    private Customer customer;

    @Enumerated(EnumType.STRING)
    @Column(name = "contact_type", length = 10, nullable = false)
    private ContactType type;

    @Column(name = "contact_value", length = 120, nullable = false)
    private String value;

    protected CustomerContact() {
    }

    // Package-private: kontak dibuat lewat Customer.addContact agar kedua sisi relasi selalu selaras.
    CustomerContact(Customer customer, ContactType type, String value) {
        this.customer = Objects.requireNonNull(customer);
        this.type = Objects.requireNonNull(type);
        this.value = Objects.requireNonNull(value).trim();
    }

    public UUID getId() {
        return id;
    }

    public Customer getCustomer() {
        return customer;
    }

    public ContactType getType() {
        return type;
    }

    public String getValue() {
        return value;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        CustomerContact other = (CustomerContact) o;
        return id != null && Objects.equals(id, other.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
