package com.example.belajar.latihan3;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration(proxyBeanMethods = false)
public class GatewayProfileConfig {

    public interface BiFastGateway {
        String endpointName();
    }

    public record RetryPolicy(boolean enabled, int maxAttempts) {
    }

    @Bean
    @Profile("dev")
    BiFastGateway devGateway() {
        return () -> "http://localhost:8090/bifast-sim";
    }

    @Bean
    @Profile("prod")
    BiFastGateway prodGateway() {
        return () -> "https://bifast.bankkenari.example.com";
    }

    @Bean
    @ConditionalOnProperty(name = "bank.bifast.retry-enabled", havingValue = "true", matchIfMissing = true)
    RetryPolicy enabledRetryPolicy() {
        return new RetryPolicy(true, 3);
    }

    @Bean
    @ConditionalOnMissingBean(RetryPolicy.class)
    RetryPolicy disabledRetryPolicy() {
        return new RetryPolicy(false, 1);
    }
}
