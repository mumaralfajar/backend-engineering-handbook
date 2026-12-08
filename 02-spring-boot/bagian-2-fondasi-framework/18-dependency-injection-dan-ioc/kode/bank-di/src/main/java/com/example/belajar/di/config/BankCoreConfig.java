// File: bank-di/src/main/java/com/example/belajar/di/config/BankCoreConfig.java
package com.example.belajar.di.config;

import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class BankCoreConfig {

    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }

    @Bean
    @ConditionalOnProperty(name = "bank.audit.mode", havingValue = "strict", matchIfMissing = true)
    AuditPolicy strictAuditPolicy() {
        return new AuditPolicy("STRICT", true);
    }

    @Bean
    @ConditionalOnMissingBean(AuditPolicy.class)
    AuditPolicy relaxedAuditPolicy() {
        return new AuditPolicy("RELAXED", false);
    }
}
