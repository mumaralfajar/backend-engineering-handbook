// File: solusi/latihan-3/src/main/java/com/example/belajar/latihan3/AtmCardRepository.java
package com.example.belajar.latihan3;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AtmCardRepository extends JpaRepository<AtmCard, UUID> {
    Optional<AtmCard> findByCardNumber(String cardNumber);
}
