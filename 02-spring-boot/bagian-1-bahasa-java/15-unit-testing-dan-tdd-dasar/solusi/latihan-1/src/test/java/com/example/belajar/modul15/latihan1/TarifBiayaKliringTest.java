package com.example.belajar.modul15.latihan1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class TarifBiayaKliringTest {

    @ParameterizedTest
    @CsvSource({
        "BIFAST, 1000000.00, 2500.00",
        "RTGS, 150000000.00, 30000.00",
        "SKN, 5000000.00, 5000.00"
    })
    void hitungBiaya_mengembalikanBiayaSesuaiJalur(String jalur, String nominal, String harapan) {
        BigDecimal biaya = TarifBiayaKliring.hitungBiaya(jalur, new BigDecimal(nominal));
        assertThat(biaya).isEqualByComparingTo(harapan);
    }

    @Test
    void hitungBiaya_jalurTidakValid_melemparException() {
        assertThatThrownBy(() -> TarifBiayaKliring.hitungBiaya("TUNAI", new BigDecimal("100000.00")))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
