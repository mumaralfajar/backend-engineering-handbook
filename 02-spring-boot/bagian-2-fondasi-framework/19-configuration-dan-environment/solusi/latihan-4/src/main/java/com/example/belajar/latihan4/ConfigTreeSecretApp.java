package com.example.belajar.latihan4;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class ConfigTreeSecretApp {
}

@ConfigurationProperties(prefix = "bank.settlement")
record SettlementSecretProps(String apiKey, String signingKey) {
}
