// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/AnatomiBankApplication.java
package com.example.belajar.anatomi;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class AnatomiBankApplication {

    public static void main(String[] args) {
        SpringApplication.run(AnatomiBankApplication.class, args);
    }

    // Menyediakan Clock UTC agar seluruh komponen waktu mudah diuji secara deterministik.
    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }
}
