// File: src/com/example/belajar/konkurensi/StructuredConcurrencyPreview.java
package com.example.belajar.konkurensi;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.concurrent.StructuredTaskScope;

// JEP 505 Structured Concurrency (Fifth Preview di JDK 25): dijalankan dengan --enable-preview --release 25
public final class StructuredConcurrencyPreview {

    public static void main(String[] args) throws Exception {
        try (var scope = StructuredTaskScope.open()) {
            var saldoTask = scope.fork(() -> new BigDecimal("4000000.00"));
            var kursTask = scope.fork(() -> new BigDecimal("1.00"));
            scope.join();

            BigDecimal total = saldoTask.get()
                    .multiply(kursTask.get())
                    .setScale(2, RoundingMode.HALF_UP);
            System.out.println("StructuredPreview total=" + total.toPlainString());
        }
    }
}
