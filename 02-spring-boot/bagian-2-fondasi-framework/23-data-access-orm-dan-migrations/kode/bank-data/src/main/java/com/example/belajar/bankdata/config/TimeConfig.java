// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/config/TimeConfig.java
package com.example.belajar.bankdata.config;

import java.time.Clock;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class TimeConfig {

    @Bean
    public Clock clock() {
        // TIMESTAMPTZ hanya menyimpan mikrodetik; tanpa tick, response POST bisa berbeda dari GET.
        return Clock.tick(Clock.systemUTC(), Duration.of(1, ChronoUnit.MICROS));
    }
}
