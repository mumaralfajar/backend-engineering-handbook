// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/health/HealthResponse.java
package com.example.belajar.anatomi.health;

import java.time.Instant;

public record HealthResponse(
        String bankName,
        String bankCode,
        String status,
        Instant timestampUtc
) {
}
