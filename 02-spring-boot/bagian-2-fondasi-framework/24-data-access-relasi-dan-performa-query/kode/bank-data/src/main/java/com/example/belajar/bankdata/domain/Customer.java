// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Customer.java
package com.example.belajar.bankdata.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "customers")
public class Customer {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "cif_number", length = 20, nullable = false, unique = true)
    private String cifNumber;

    @Column(name = "nik", length = 16, nullable = false, unique = true)
    private String nik;

    @Column(name = "full_name", length = 150, nullable = false)
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(name = "kyc_status", length = 20, nullable = false)
    private CustomerKycStatus kycStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // Sisi inverse (mappedBy): rekening disimpan lewat Account.customer, bukan lewat List ini.
    @OneToMany(mappedBy = "customer")
    @OrderBy("accountNumber")
    private List<Account> accounts = new ArrayList<>();

    // Kontak tidak punya hidup di luar nasabahnya, jadi siklus hidupnya ikut induk.
    @OneToMany(mappedBy = "customer", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("type, value")
    private List<CustomerContact> contacts = new ArrayList<>();

    protected Customer() {
    }

    public Customer(String cifNumber, String nik, String fullName, CustomerKycStatus kycStatus, Instant createdAt) {
        this.cifNumber = cifNumber.trim().toUpperCase();
        this.nik = nik.trim();
        this.fullName = fullName.trim();
        this.kycStatus = Objects.requireNonNull(kycStatus);
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public CustomerContact addContact(ContactType type, String value) {
        CustomerContact contact = new CustomerContact(this, type, value);
        contacts.add(contact);
        return contact;
    }

    public void removeContact(CustomerContact contact) {
        // orphanRemoval mengubah penghapusan dari List ini menjadi DELETE saat flush.
        contacts.remove(contact);
    }

    public List<Account> getAccounts() {
        return Collections.unmodifiableList(accounts);
    }

    public List<CustomerContact> getContacts() {
        return Collections.unmodifiableList(contacts);
    }

    public UUID getId() {
        return id;
    }

    public String getCifNumber() {
        return cifNumber;
    }

    public String getNik() {
        return nik;
    }

    public String getFullName() {
        return fullName;
    }

    public CustomerKycStatus getKycStatus() {
        return kycStatus;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)) return false;
        Customer other = (Customer) o;
        // Lewat getter: bila other adalah proxy Hibernate, field id-nya kosong.
        return id != null && Objects.equals(id, other.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
