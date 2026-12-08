// File: bank-config/src/main/java/com/example/belajar/configdemo/BankConfigApplication.java
package com.example.belajar.configdemo;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
@ConfigurationPropertiesScan
public class BankConfigApplication {

    public static void main(String[] args) {
        SpringApplication.run(BankConfigApplication.class, args);
    }

    @Bean
    public Clock systemClock() {
        return Clock.systemUTC();
    }
}
