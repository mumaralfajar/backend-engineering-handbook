// Solusi Latihan 1: compact source file Java 25 menampilkan 8 primitif & BigDecimal dengan text block.
import java.math.BigDecimal;
import java.util.Locale;

static final Locale LOCALE_ID = Locale.of("id", "ID");
static final BigDecimal BIAYA_ADMIN_BULANAN = new BigDecimal("6500.00");

void main() {
    byte kodeCabang = 7;
    short kodeProduk = 2010;
    int jumlahTransaksiBulan = 142;
    long totalVolumeSen = 4_850_000_000L;
    float faktorRisiko = 0.15f;
    double kursTengah = 15850.50;
    boolean akunPrioritas = true;
    char segmen = 'P';
    var saldoUtama = new BigDecimal("25000000.00");
    BigDecimal proyeksiSaldo = saldoUtama.subtract(BIAYA_ADMIN_BULANAN);

    String kartu = String.format(LOCALE_ID, """
            === Kartu Profil Rekening · Bank Rekaan Nusantara ===
            Segmen  : %c | Cabang: %d | Produk: %d | Prioritas: %b
            Trx/Bln : %d | Faktor: %.2f | Kurs Ref: %,.2f
            Volume  : %,d sen
            """, segmen, kodeCabang, kodeProduk, akunPrioritas, jumlahTransaksiBulan, faktorRisiko, kursTengah, totalVolumeSen);

    System.out.print(kartu);
    System.out.printf(LOCALE_ID, "Saldo Awal : Rp %,.2f%n", saldoUtama);
    System.out.printf(LOCALE_ID, "Saldo Bersih (-Admin Rp %,.2f): Rp %,.2f%n", BIAYA_ADMIN_BULANAN, proyeksiSaldo);
}
