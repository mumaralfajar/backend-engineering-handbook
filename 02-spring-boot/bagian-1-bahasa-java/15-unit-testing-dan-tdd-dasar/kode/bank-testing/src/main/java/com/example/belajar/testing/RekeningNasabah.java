// File: bank-testing/src/main/java/com/example/belajar/testing/RekeningNasabah.java
package com.example.belajar.testing;

import java.math.BigDecimal;

public record RekeningNasabah(String nomorRekening, BigDecimal saldo, boolean aktif) {}
