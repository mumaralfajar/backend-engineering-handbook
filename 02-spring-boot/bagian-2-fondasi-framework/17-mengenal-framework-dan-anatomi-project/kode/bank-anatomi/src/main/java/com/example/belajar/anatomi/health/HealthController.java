// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/health/HealthController.java
package com.example.belajar.anatomi.health;

import java.time.Clock;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final Clock clock;

    public HealthController(Clock clock) {
        this.clock = clock;
    }

    @GetMapping
    public HealthResponse cekKesehatan() {
        return new HealthResponse(
                "PT Bank Kenari Contoh",
                "990",
                "UP",
                clock.instant()
        );
    }
}
