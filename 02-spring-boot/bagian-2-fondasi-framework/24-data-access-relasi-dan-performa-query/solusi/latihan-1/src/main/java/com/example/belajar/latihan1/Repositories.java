// File: solusi/latihan-1/src/main/java/com/example/belajar/latihan1/Repositories.java
package com.example.belajar.latihan1;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

// Tiga repository kecil dikumpulkan di satu file hanya untuk ringkas; di project nyata satu file per interface.
interface BranchRepository extends JpaRepository<Branch, Long> {
    Optional<Branch> findByCode(String code);
}

interface OfficerRepository extends JpaRepository<Officer, UUID> {
}

interface CertificationRepository extends JpaRepository<Certification, String> {
}
