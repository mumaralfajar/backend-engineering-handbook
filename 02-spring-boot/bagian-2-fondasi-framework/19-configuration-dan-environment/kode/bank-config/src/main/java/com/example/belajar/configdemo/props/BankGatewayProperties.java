// File: bank-config/src/main/java/com/example/belajar/configdemo/props/BankGatewayProperties.java
package com.example.belajar.configdemo.props;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "bank.gateway")
@Validated
public record BankGatewayProperties(
        @NotBlank String endpointUrl,
        @Min(100) @Max(30000) int timeoutMs,
        @NotBlank String apiKey
) {
    public boolean hasConfiguredApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }
}
