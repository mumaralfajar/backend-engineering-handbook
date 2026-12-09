// File: solusi/latihan-3/src/main/java/com/example/belajar/latihan3/AtmCard.java
package com.example.belajar.latihan3;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "atm_cards")
public class AtmCard {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "card_number", length = 16, nullable = false, unique = true)
    private String cardNumber;

    @Column(name = "account_number", length = 20, nullable = false)
    private String accountNumber;

    @Column(name = "status", length = 20, nullable = false)
    private String status;

    @Column(name = "daily_atm_limit", precision = 19, scale = 2, nullable = false)
    private BigDecimal dailyAtmLimit;

    @Column(name = "issued_at", nullable = false, updatable = false)
    private Instant issuedAt;

    protected AtmCard() {
    }

    public UUID getId() {
        return id;
    }

    public String getCardNumber() {
        return cardNumber;
    }

    public BigDecimal getDailyAtmLimit() {
        return dailyAtmLimit;
    }
}
