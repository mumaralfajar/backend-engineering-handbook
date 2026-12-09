// File: kode/bank-data/src/test/java/com/example/belajar/mappingprobe/EagerAccount.java
package com.example.belajar.mappingprobe;

import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.domain.DigitalService;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

// SENGAJA SALAH, hanya untuk test: @ManyToOne tanpa fetch (EAGER) dan @ManyToMany bertipe List.
// Package ini di luar package aplikasi, jadi tidak ikut dipindai aplikasi.
@Entity
@Table(name = "accounts")
public class EagerAccount {

    @Id
    private UUID id;

    @Column(name = "account_number")
    private String accountNumber;

    @ManyToOne
    @JoinColumn(name = "customer_id")
    private Customer customer;

    @ManyToMany
    @JoinTable(
            name = "account_services",
            joinColumns = @JoinColumn(name = "account_id"),
            inverseJoinColumns = @JoinColumn(name = "service_code"))
    private List<DigitalService> services = new ArrayList<>();

    protected EagerAccount() {
    }

    public List<DigitalService> getServices() {
        return services;
    }
}
