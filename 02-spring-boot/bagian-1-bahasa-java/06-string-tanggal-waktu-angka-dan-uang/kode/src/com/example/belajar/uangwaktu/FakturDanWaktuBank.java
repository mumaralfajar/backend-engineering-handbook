// File: src/com/example/belajar/uangwaktu/FakturDanWaktuBank.java
package com.example.belajar.uangwaktu;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class FakturDanWaktuBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");
    private static final ZoneId WIB_ZONE = ZoneId.of("Asia/Jakarta");
    private static final ZoneId WITA_ZONE = ZoneId.of("Asia/Makassar");
    private static final ZoneId WIT_ZONE = ZoneId.of("Asia/Jayapura");

    // Pattern di-compile sekali sebagai constant agar hemat CPU dan aman multithread
    private static final Pattern POLA_REK =
        Pattern.compile("^BRN-(?<cabang>\\d{4})-(?<urut>\\d{6})$");

    static boolean cekSetelahCutOff(Clock clock, LocalTime batasWib) {
        ZonedDateTime sekarangWib = ZonedDateTime.now(clock).withZoneSameInstant(WIB_ZONE);
        return sekarangWib.toLocalTime().isAfter(batasWib);
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — String, Waktu, Angka & Uang ===");

        // 1. String immutability vs StringBuilder & String.format Locale id-ID
        String awal = "TRX-202608";
        String sesudah = awal.concat("-01");
        boolean refSama = (awal == sesudah);

        StringBuilder sb = new StringBuilder(64);
        sb.append(sesudah).append(" | ").append("KLIRING-RTGS");
        System.out.println("String refSamaSetelahConcat=" + refSama + " | StringBuilder='" + sb + "'");

        BigDecimal pokok = new BigDecimal("2450500.00");
        NumberFormat fmtId = NumberFormat.getNumberInstance(ID_LOCALE);
        fmtId.setMinimumFractionDigits(2);
        fmtId.setMaximumFractionDigits(2);
        String msg = String.format(ID_LOCALE, "Format id-ID=Rp %s | Invariant=%s", fmtId.format(pokok), pokok.toPlainString());
        System.out.println(msg);

        // 2. BigDecimal dari String vs jebakan double, RoundingMode, divide & compareTo vs equals
        BigDecimal dariDouble = new BigDecimal(0.1);
        BigDecimal dariString = new BigDecimal("0.1");
        BigDecimal pajakHalfUp = new BigDecimal("1250005").multiply(new BigDecimal("0.11"))
            .setScale(0, RoundingMode.HALF_UP);
        BigDecimal bulatEven = new BigDecimal("12.5").setScale(0, RoundingMode.HALF_EVEN);
        BigDecimal bulatUp = new BigDecimal("12.5").setScale(0, RoundingMode.HALF_UP);
        BigDecimal bagiCicilan = new BigDecimal("1000000").divide(new BigDecimal("3"), 2, RoundingMode.HALF_UP);

        BigDecimal a = new BigDecimal("100.0");
        BigDecimal b = new BigDecimal("100.00");
        System.out.println(
            "BigDecimal(0.1) eksak=" + dariDouble.toString().equals("0.1")
                + ", String eksak=" + dariString.toString().equals("0.1")
                + " | 12.5 HALF_EVEN=" + bulatEven
                + ", HALF_UP=" + bulatUp
                + " | PPN=" + pajakHalfUp
                + " | 1jt/3=" + bagiCicilan);
        System.out.println("Scale compare: equals(100.0,100.00)=" + a.equals(b) + " vs compareTo==0 -> " + (a.compareTo(b) == 0));

        // 3. java.time: Instant (UTC), LocalDate, LocalDateTime, ZonedDateTime (WIB/WITA/WIT)
        Instant momenUtc = Instant.parse("2026-08-17T08:15:00Z");
        DateTimeFormatter fmtWaktu = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm z");
        ZonedDateTime wib = momenUtc.atZone(WIB_ZONE);
        ZonedDateTime wita = momenUtc.atZone(WITA_ZONE);
        ZonedDateTime wit = momenUtc.atZone(WIT_ZONE);

        LocalDate jatuhTempo = wib.toLocalDate().plusDays(14);
        LocalDateTime waktuForm = LocalDateTime.of(2026, 8, 17, 15, 15);
        System.out.println("Instant -> WIB=" + wib.format(fmtWaktu) + " | WITA=" + wita.format(fmtWaktu) + " | WIT=" + wit.format(fmtWaktu));
        System.out.println("LocalDate tempo=" + jatuhTempo + " | LocalDateTime form=" + waktuForm);

        // 4. Clock.fixed untuk pengujian deterministik cut-off 15:00 WIB
        Clock sebelumCutoff = Clock.fixed(Instant.parse("2026-08-17T07:55:00Z"), WIB_ZONE); // 14:55 WIB
        Clock sesudahCutoff = Clock.fixed(Instant.parse("2026-08-17T08:15:00Z"), WIB_ZONE); // 15:15 WIB
        LocalTime batas = LocalTime.of(15, 0);
        System.out.println("Clock.fixed 14:55 lewatCutoff=" + cekSetelahCutOff(sebelumCutoff, batas)
            + " | 15:15 lewatCutoff=" + cekSetelahCutOff(sesudahCutoff, batas));

        // 5. Pattern & Matcher named groups
        Matcher matcherSah = POLA_REK.matcher("BRN-1001-045821");
        if (matcherSah.matches()) {
            System.out.println("Regex rekening sah -> cabang=" + matcherSah.group("cabang") + ", urut=" + matcherSah.group("urut"));
        }
        boolean invalidOk = POLA_REK.matcher("BRN-10-45").matches();
        System.out.println("Regex rekening invalid diterima=" + invalidOk);
    }
}
