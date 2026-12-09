// File: solusi/latihan-4/src/main/java/com/example/belajar/latihan4/Latihan4Application.java
package com.example.belajar.latihan4;

import java.time.Clock;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class Latihan4Application {

    @Bean
    public Clock clock() {
        // TIMESTAMPTZ hanya menyimpan mikrodetik; tanpa tick, response POST bisa berbeda dari GET.
        return Clock.tick(Clock.systemUTC(), Duration.of(1, ChronoUnit.MICROS));
    }
}
