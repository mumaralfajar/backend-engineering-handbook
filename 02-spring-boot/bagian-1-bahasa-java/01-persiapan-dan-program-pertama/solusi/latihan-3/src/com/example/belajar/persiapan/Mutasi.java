// File: solusi/latihan-3/src/com/example/belajar/persiapan/Mutasi.java

package com.example.belajar.persiapan;

import java.math.BigDecimal;
import java.time.Instant;

public record Mutasi(
    String kodeReferensi,
    String tipe,
    BigDecimal nominal,
    Instant waktuUtc
) {}
