// File: src/com/example/belajar/oop/AturanPembukaan.java
package com.example.belajar.oop;

import java.math.BigDecimal;

// Tanpa modifier 'public': hanya terlihat oleh class lain di package com.example.belajar.oop
final class AturanPembukaan {
    static final BigDecimal SETORAN_MINIMAL_IDR = new BigDecimal("50000.00");

    private AturanPembukaan() {}

    static boolean lolosSetoranMinimal(BigDecimal nominal) {
        return nominal != null && nominal.compareTo(SETORAN_MINIMAL_IDR) >= 0;
    }
}
