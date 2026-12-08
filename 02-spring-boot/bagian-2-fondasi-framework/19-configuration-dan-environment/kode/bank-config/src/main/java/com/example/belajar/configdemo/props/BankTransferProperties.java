// File: bank-config/src/main/java/com/example/belajar/configdemo/props/BankTransferProperties.java
package com.example.belajar.configdemo.props;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "bank.transfer")
@Validated
public record BankTransferProperties(
        @NotBlank String currency,
        @NotNull @DecimalMin("10000.00") BigDecimal minTransferIdr,
        @NotNull @DecimalMin("100000.00") BigDecimal maxDailyLimitIdr,
        @Valid @NotNull FeeSchedule fee
) {
    public record FeeSchedule(
            @NotNull @DecimalMin("0.00") BigDecimal flatIdr
    ) {
    }

    @AssertTrue(message = "maxDailyLimitIdr harus lebih besar atau sama dengan minTransferIdr")
    public boolean isLimitRangeValid() {
        return minTransferIdr == null
                || maxDailyLimitIdr == null
                || maxDailyLimitIdr.compareTo(minTransferIdr) >= 0;
    }
}
