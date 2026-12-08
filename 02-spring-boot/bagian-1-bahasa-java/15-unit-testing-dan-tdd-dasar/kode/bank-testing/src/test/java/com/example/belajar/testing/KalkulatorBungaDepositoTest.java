// File: bank-testing/src/test/java/com/example/belajar/testing/KalkulatorBungaDepositoTest.java
package com.example.belajar.testing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class KalkulatorBungaDepositoTest {

    @ParameterizedTest
    @CsvSource({
        "12000000.00, 3, 120000.00",
        "12000000.00, 6, 300000.00",
        "12000000.00, 12, 720000.00"
    })
    void hitungImbalHasil_tenorValid_sesuaiTarifTahunan(String pokok, int tenor, String harapan) {
        // Arrange
        var nominalPokok = new BigDecimal(pokok);

        // Act
        BigDecimal bunga = KalkulatorBungaDeposito.hitungImbalHasil(nominalPokok, tenor);

        // Assert
        assertThat(bunga).isEqualByComparingTo(harapan);
    }

    @Test
    void hitungImbalHasil_tenorTidakDidukung_melemparIllegalArgumentException() {
        assertThatThrownBy(() -> KalkulatorBungaDeposito.hitungImbalHasil(new BigDecimal("1000000.00"), 9))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Tenor tidak didukung");
    }
}
