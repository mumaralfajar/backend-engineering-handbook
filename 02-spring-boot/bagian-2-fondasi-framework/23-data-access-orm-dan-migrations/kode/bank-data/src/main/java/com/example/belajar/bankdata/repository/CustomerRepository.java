// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/CustomerRepository.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.Customer;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomerRepository extends JpaRepository<Customer, UUID> {
    Optional<Customer> findByCifNumber(String cifNumber);
}
