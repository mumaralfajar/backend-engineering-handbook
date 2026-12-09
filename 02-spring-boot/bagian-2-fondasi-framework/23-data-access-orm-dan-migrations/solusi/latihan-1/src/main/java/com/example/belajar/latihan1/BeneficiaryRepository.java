// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/BeneficiaryRepository.java
package com.example.belajar.latihan1;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BeneficiaryRepository extends JpaRepository<Beneficiary, UUID> {
}
