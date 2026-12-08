// File: src/com/example/belajar/generik/GenerikDanNullBank.java
package com.example.belajar.generik;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

public final class GenerikDanNullBank {

    // Penanda gaya JSpecify (di Spring Framework 7 / Spring Boot 4 gunakan org.jspecify.annotations.NullMarked & Nullable)
    @Target({ElementType.TYPE, ElementType.PACKAGE})
    @Retention(RetentionPolicy.RUNTIME)
    @interface NullMarkedKontrak {}

    @Target({ElementType.TYPE_USE, ElementType.PARAMETER, ElementType.METHOD})
    @Retention(RetentionPolicy.RUNTIME)
    @interface NullableKontrak {}

    public sealed interface AkunDasar permits AkunTabungan, AkunGiro {
        String nomor();
        BigDecimal saldo();
    }

    public record AkunTabungan(String nomor, BigDecimal saldo) implements AkunDasar {}
    public record AkunGiro(String nomor, BigDecimal saldo, BigDecimal plafon) implements AkunDasar {}
    public record KontakOpsional(String nomor, @NullableKontrak String email) {}

    // 1. Generic class dengan bounded type + method generic
    public static final class KotakRespon<T> {
        private final T data;
        private final String kodeStatus;

        public KotakRespon(T data, String kodeStatus) {
            this.data = Objects.requireNonNull(data, "data wajib diisi");
            this.kodeStatus = Objects.requireNonNull(kodeStatus, "kodeStatus wajib diisi");
        }

        public T data() {
            return data;
        }

        public String kodeStatus() {
            return kodeStatus;
        }
    }

    public static <T extends Comparable<T>> T cariNilaiTertinggi(List<T> daftar) {
        if (daftar.isEmpty()) {
            throw new IllegalArgumentException("Daftar tidak boleh kosong");
        }
        T maksimal = daftar.getFirst();
        for (int i = 1; i < daftar.size(); i++) {
            T kandidat = daftar.get(i);
            if (kandidat.compareTo(maksimal) > 0) {
                maksimal = kandidat;
            }
        }
        return maksimal;
    }

    // 2. PECS (Producer Extends, Consumer Super)
    // Sumber hanya dibaca (Producer) -> ? extends AkunDasar
    public static BigDecimal hitungTotalSaldo(List<? extends AkunDasar> sumberAkun) {
        BigDecimal total = BigDecimal.ZERO;
        for (AkunDasar akun : sumberAkun) {
            total = total.add(akun.saldo());
        }
        return total;
    }

    // Tujuan hanya ditulisi objek AkunTabungan (Consumer) -> ? super AkunTabungan
    public static void salinAkunTabunganKe(
            List<AkunTabungan> sumber,
            List<? super AkunTabungan> tujuan) {
        tujuan.addAll(sumber);
    }

    // 3. Mengatasi Type Erasure dengan Supplier<T> / Class<T> token
    public static <T> List<T> buatDaftarSampel(Supplier<T> pabrik, int jumlah) {
        List<T> hasil = new ArrayList<>(jumlah);
        for (int i = 0; i < jumlah; i++) {
            hasil.add(pabrik.get());
        }
        return hasil;
    }

    // 4. Layanan gaya @NullMarked (JSpecify): seluruh tipe non-null secara default kecuali bertanda @NullableKontrak
    @NullMarkedKontrak
    public static final class LayananNasabahNullSafe {
        private final Map<String, String> indeksNasabah = Map.of(
                "NSB-01", "Rina Kusuma",
                "NSB-02", "Bambang Wijaya"
        );

        public Optional<String> cariNama(@NullableKontrak String kodeNasabah) {
            if (kodeNasabah == null || kodeNasabah.isBlank()) {
                return Optional.empty();
            }
            return Optional.ofNullable(indeksNasabah.get(kodeNasabah.trim().toUpperCase(Locale.ROOT)));
        }

        // Kembalikan List.of() kosong alih-alih Optional<List<String>>!
        public List<String> cariTagAktif(@NullableKontrak String kodeNasabah) {
            if (kodeNasabah == null || !indeksNasabah.containsKey(kodeNasabah)) {
                return List.of();
            }
            return List.of("PRIORITAS", "KLIRING_CEPAT");
        }
    }

    private GenerikDanNullBank() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Generics & Null Safety Java ===");

        // 1. Generic class & bounded method
        var tab1 = new AkunTabungan("TAB-01", new BigDecimal("1250000.00"));
        var giro1 = new AkunGiro("GIR-01", new BigDecimal("5500000.00"), new BigDecimal("2000000.00"));
        var respon = new KotakRespon<>(tab1, "OK_DITEMUKAN");
        BigDecimal tertinggi = cariNilaiTertinggi(List.of(tab1.saldo(), giro1.saldo()));
        System.out.printf(Locale.ROOT, "GenericKotak=%s (%s) | Tertinggi=%s%n",
                respon.data().nomor(), respon.kodeStatus(), tertinggi.toPlainString());

        // 2. PECS wildcards
        List<AkunTabungan> daftarTabungan = List.of(tab1);
        List<AkunDasar> portofolioCampuran = new ArrayList<>();
        portofolioCampuran.add(giro1);
        salinAkunTabunganKe(daftarTabungan, portofolioCampuran); // ? super AkunTabungan menerima List<AkunDasar>
        BigDecimal totalSemua = hitungTotalSaldo(portofolioCampuran); // ? extends AkunDasar menerima List<AkunTabungan> & List<AkunDasar>
        System.out.printf(Locale.ROOT, "PECS TotalSaldo=%s (jumlahAkun=%d)%n",
                totalSemua.toPlainString(), portofolioCampuran.size());

        // 3. Type erasure runtime proof
        List<String> listStr = new ArrayList<>();
        List<Integer> listInt = new ArrayList<>();
        boolean terhapusSaatRuntime = listStr.getClass() == listInt.getClass();
        List<AkunTabungan> duplikat = buatDaftarSampel(() -> new AkunTabungan("TMP-00", BigDecimal.ZERO), 2);
        System.out.printf("TypeErasure SamaClass=%b | PabrikSupplier=%d%n", terhapusSaatRuntime, duplikat.size());

        // 4. Optional orElse (eager) vs orElseGet (lazy) + anti-null JSpecify style
        var layanan = new LayananNasabahNullSafe();
        AtomicInteger hitungEager = new AtomicInteger(0);
        AtomicInteger hitungLazy = new AtomicInteger(0);

        String viaOrElse = layanan.cariNama("NSB-01").orElse(hitungCadangan(hitungEager));
        String viaOrElseGet = layanan.cariNama("NSB-01").orElseGet(() -> hitungCadangan(hitungLazy));
        System.out.printf("Optional: hasil=%s | eagerDipanggil=%d | lazyDipanggil=%d%n",
                viaOrElse.equals(viaOrElseGet) ? viaOrElse : "BEDA",
                hitungEager.get(), hitungLazy.get());

        // 5. Null aman & empty collection + Helpful NPE message check (JDK 14+)
        List<String> tagKosong = layanan.cariTagAktif(null);
        String pesanNpe = "";
        try {
            var kontak = new KontakOpsional("NSB-03", null);
            kontak.email().length();
        } catch (NullPointerException ex) {
            pesanNpe = ex.getMessage() != null && ex.getMessage().contains("KontakOpsional.email()")
                    ? "HELPFUL_NPE_TERCATAT"
                    : "NPE_BIASA";
        }
        System.out.printf("JSpecifyStyle tagKosong=%d | HelpfulNPE=%s%n", tagKosong.size(), pesanNpe);
    }

    private static String hitungCadangan(AtomicInteger penghitung) {
        penghitung.incrementAndGet();
        return "TAMU_ANONIM";
    }
}
