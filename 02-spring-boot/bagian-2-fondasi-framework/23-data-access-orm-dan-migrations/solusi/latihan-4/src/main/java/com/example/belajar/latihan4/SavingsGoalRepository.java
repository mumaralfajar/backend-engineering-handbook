// File: solusi/latihan-4/src/main/java/com/example/belajar/latihan4/SavingsGoalRepository.java
package com.example.belajar.latihan4;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavingsGoalRepository extends JpaRepository<SavingsGoal, UUID> {
    Optional<SavingsGoal> findByAccountNumber(String accountNumber);
}
