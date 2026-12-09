// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/BranchRepository.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.Branch;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BranchRepository extends JpaRepository<Branch, Long> {
    Optional<Branch> findByCode(String code);
}
