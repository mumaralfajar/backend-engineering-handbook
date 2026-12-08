// File: bank-testing/src/main/java/com/example/belajar/testing/LayananTransfer.java
package com.example.belajar.testing;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public final class LayananTransfer {
    private static final BigDecimal BIAYA_ADMIN = new BigDecimal("2500.00");
    private static final ZoneId ZONA_WIB = ZoneId.of("Asia/Jakarta");

    private final RekeningRepository repository;
    private final AuditTransferGateway auditGateway;
    private final Clock clock;

    public LayananTransfer(
            RekeningRepository repository, AuditTransferGateway auditGateway, Clock clock) {
        this.repository = repository;
        this.auditGateway = auditGateway;
        this.clock = clock;
    }

    public BigDecimal transfer(String sumberNo, String tujuanNo, BigDecimal nominal) {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal transfer harus lebih dari nol.");
        }

        int jamWib = ZonedDateTime.now(clock).withZoneSameInstant(ZONA_WIB).getHour();
        if (jamWib < 8 || jamWib >= 20) {
            throw new IllegalStateException("Kliring hanya beroperasi pukul 08:00-20:00 WIB.");
        }

        RekeningNasabah asal = repository
                .cariBerdasarkanNomor(sumberNo)
                .orElseThrow(() -> new IllegalArgumentException("Rekening tidak ditemukan: " + sumberNo));

        if (!asal.aktif()) {
            throw new IllegalStateException("Rekening tidak aktif: " + sumberNo);
        }

        BigDecimal totalDidebit = nominal.add(BIAYA_ADMIN);
        if (asal.saldo().compareTo(totalDidebit) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi termasuk biaya admin.");
        }

        repository.simpan(new RekeningNasabah(asal.nomorRekening(), asal.saldo().subtract(totalDidebit), true));
        auditGateway.catat(sumberNo, tujuanNo, totalDidebit);
        return totalDidebit;
    }
}
