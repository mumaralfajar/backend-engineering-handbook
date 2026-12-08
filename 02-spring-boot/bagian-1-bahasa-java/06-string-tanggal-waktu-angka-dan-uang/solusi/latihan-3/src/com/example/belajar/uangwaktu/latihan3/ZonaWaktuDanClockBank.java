package com.example.belajar.uangwaktu.latihan3;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

public final class ZonaWaktuDanClockBank {
    public static void main(String[] args) {
        Instant nowUtc = Instant.parse("2026-08-17T08:05:00Z");
        Clock fixed = Clock.fixed(nowUtc, ZoneId.of("Asia/Jakarta"));
        ZonedDateTime wib = ZonedDateTime.now(fixed);
        ZonedDateTime wit = wib.withZoneSameInstant(ZoneId.of("Asia/Jayapura"));

        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
        boolean lewat = wib.toLocalTime().isAfter(LocalTime.of(15, 0));

        System.out.println("WIB=" + wib.format(fmt) + " | WIT=" + wit.format(fmt) + " | LewatCutoff=" + lewat);
    }
}
