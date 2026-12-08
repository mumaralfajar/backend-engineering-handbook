package com.example.belajar.modul15.latihan4;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class PoinLoyalitasTest {

    @ParameterizedTest
    @CsvSource({
        "55000.00, false, 5",
        "55000.00, true, 10",
        "0.00, false, 0"
    })
    void hitungPoin_sesuaiKelipatanSepuluhRibu(String nilai, boolean akhirPekan, int harapan) {
        assertThat(PoinLoyalitas.hitungPoin(new BigDecimal(nilai), akhirPekan)).isEqualTo(harapan);
    }

    @Test
    void hitungPoin_nilaiNegatif_melemparException() {
        assertThatThrownBy(() -> PoinLoyalitas.hitungPoin(new BigDecimal("-1.00"), false))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
