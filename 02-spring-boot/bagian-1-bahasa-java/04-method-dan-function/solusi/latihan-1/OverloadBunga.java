// Solusi Latihan 1: compact source file Java 25 memakai overloading dan varargs BigDecimal...
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

static final Locale LOCALE_ID = Locale.of("id", "ID");

static BigDecimal hitungBunga(BigDecimal pokok, BigDecimal persenTahun) {
    return hitungBunga(pokok, persenTahun, 12);
}

static BigDecimal hitungBunga(BigDecimal pokok, BigDecimal persenTahun, int bulan) {
    return pokok
            .multiply(persenTahun.divide(new BigDecimal("100"), 8, RoundingMode.HALF_UP))
            .multiply(BigDecimal.valueOf(bulan))
            .divide(new BigDecimal("12"), 2, RoundingMode.HALF_UP);
}

static BigDecimal jumlahkanSetoran(BigDecimal... daftarSetoran) {
    BigDecimal total = BigDecimal.ZERO;
    for (BigDecimal s : daftarSetoran) {
        total = total.add(s);
    }
    return total.setScale(2, RoundingMode.HALF_UP);
}

void main() {
    BigDecimal totalSetor = jumlahkanSetoran(new BigDecimal("1000000"), new BigDecimal("2500000"), new BigDecimal("1500000"));
    BigDecimal bungaSetahun = hitungBunga(totalSetor, new BigDecimal("4.80"));
    BigDecimal bunga6Bulan = hitungBunga(totalSetor, new BigDecimal("4.80"), 6);

    System.out.printf(LOCALE_ID, "Total Varargs : Rp %,.2f%n", totalSetor);
    System.out.printf(LOCALE_ID, "Bunga 12 bln  : Rp %,.2f%n", bungaSetahun);
    System.out.printf(LOCALE_ID, "Bunga 6 bln   : Rp %,.2f%n", bunga6Bulan);
}
