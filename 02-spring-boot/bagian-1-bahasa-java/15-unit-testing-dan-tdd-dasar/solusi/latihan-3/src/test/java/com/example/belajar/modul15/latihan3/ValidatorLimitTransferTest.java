package com.example.belajar.modul15.latihan3;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ValidatorLimitTransferTest {

    @ParameterizedTest
    @CsvSource({
        "SILVER, 25000000.00, true",
        "SILVER, 25000001.00, false",
        "GOLD, 100000000.00, true",
        "PRIORITAS, 500000000.00, true",
        "PRIORITAS, 0.00, false"
    })
    void diizinkan_memvalidasiBatasSesuaiTier(String tier, String nominal, boolean harapan) {
        assertThat(ValidatorLimitTransfer.diizinkan(tier, new BigDecimal(nominal))).isEqualTo(harapan);
    }

    @Test
    void diizinkan_tierTidakValid_melemparException() {
        assertThatThrownBy(() -> ValidatorLimitTransfer.diizinkan("BASIC", new BigDecimal("1000.00")))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
