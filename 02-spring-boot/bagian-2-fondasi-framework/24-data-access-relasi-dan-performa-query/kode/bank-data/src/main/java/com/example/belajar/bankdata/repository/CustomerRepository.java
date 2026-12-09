// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/CustomerRepository.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.Customer;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerRepository extends JpaRepository<Customer, UUID> {

    Optional<Customer> findByCifNumber(String cifNumber);

    @EntityGraph(attributePaths = "accounts")
    Optional<Customer> findWithAccountsByCifNumber(String cifNumber);

    // Query kedua untuk koleksi kedua: dua List tidak bisa di-fetch dalam satu query.
    @Query("SELECT c FROM Customer c LEFT JOIN FETCH c.contacts WHERE c.id = :id")
    Optional<Customer> fetchContacts(@Param("id") UUID id);

    // Interface projection: SELECT hanya memuat kolom yang punya getter di CustomerNameView.
    List<CustomerNameView> findByFullNameStartingWithOrderByFullName(String prefix);
}
