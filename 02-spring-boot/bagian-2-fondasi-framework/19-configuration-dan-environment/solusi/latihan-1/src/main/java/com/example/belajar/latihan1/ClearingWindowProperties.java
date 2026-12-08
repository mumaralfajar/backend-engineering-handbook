package com.example.belajar.latihan1;

import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@ConfigurationProperties(prefix = "bank.clearing")
public record ClearingWindowProperties(
        String cutoffWib,
        BigDecimal maxBatchIdr,
        boolean autoRetryEnabled
) {
}

@Configuration
@EnableConfigurationProperties(ClearingWindowProperties.class)
class Latihan1Config {
}
