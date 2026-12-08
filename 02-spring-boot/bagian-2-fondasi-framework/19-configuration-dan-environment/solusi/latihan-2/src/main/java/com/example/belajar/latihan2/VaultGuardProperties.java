package com.example.belajar.latihan2;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "bank.vault")
@Validated
public record VaultGuardProperties(
        @NotBlank String routingCode,
        @NotNull @DecimalMin("10000.00") BigDecimal minReserveIdr,
        @NotNull @DecimalMin("100000.00") BigDecimal ceilingReserveIdr
) {
    @AssertTrue(message = "ceilingReserveIdr harus >= minReserveIdr")
    public boolean isValidRange() {
        return minReserveIdr == null
                || ceilingReserveIdr == null
                || ceilingReserveIdr.compareTo(minReserveIdr) >= 0;
    }
}

@Configuration
@EnableConfigurationProperties(VaultGuardProperties.class)
class Latihan2Config {
}
