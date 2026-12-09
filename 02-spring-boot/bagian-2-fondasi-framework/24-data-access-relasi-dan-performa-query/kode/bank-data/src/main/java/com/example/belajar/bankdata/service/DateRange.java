// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/DateRange.java
package com.example.belajar.bankdata.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

// Rentang tanggal kalender (inklusif) yang diterjemahkan ke [from, to) dalam UTC memakai zona waktu cabang.
public record DateRange(LocalDate from, LocalDate to) {

    private static final LocalDate EARLIEST = LocalDate.of(2000, 1, 1);
    private static final LocalDate LATEST = LocalDate.of(2100, 12, 31);

    public DateRange {
        from = from == null ? EARLIEST : from;
        to = to == null ? LATEST : to;
        // Tanpa batas ini, tahun seperti +999999999 lolos parsing lalu baru gagal di bawah sana.
        if (isOutOfBounds(from) || isOutOfBounds(to)) {
            throw new InvalidRequestException("Tanggal harus di antara " + EARLIEST + " dan " + LATEST + ".");
        }
        if (from.isAfter(to)) {
            throw new InvalidRequestException("Parameter from tidak boleh sesudah to.");
        }
    }

    public Instant startInstant(ZoneId zone) {
        return from.atStartOfDay(zone).toInstant();
    }

    public Instant endExclusiveInstant(ZoneId zone) {
        return to.plusDays(1).atStartOfDay(zone).toInstant();
    }

    private static boolean isOutOfBounds(LocalDate date) {
        return date.isBefore(EARLIEST) || date.isAfter(LATEST);
    }
}
