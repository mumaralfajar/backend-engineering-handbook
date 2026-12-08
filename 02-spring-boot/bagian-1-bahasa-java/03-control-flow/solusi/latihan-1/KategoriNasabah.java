// Solusi Latihan 1: compact source file Java 25 memakai if/else, ternary, dan switch expression.
import java.math.BigDecimal;
import java.util.Locale;

void main(String[] args) {
    Locale localeId = Locale.of("id", "ID");
    BigDecimal saldo = args.length > 0 ? new BigDecimal(args[0]) : new BigDecimal("75000000");

    if (saldo.compareTo(BigDecimal.ZERO) < 0) {
        System.err.println("Error: saldo nasabah tidak boleh negatif.");
        System.exit(1);
        return;
    }

    int levelKode = saldo.compareTo(new BigDecimal("100000000")) >= 0 ? 3
            : saldo.compareTo(new BigDecimal("10000000")) >= 0 ? 2 : 1;

    String tier = switch (levelKode) {
        case 3 -> "PRIORITAS_UTAMA";
        case 2 -> {
            String catatan = saldo.compareTo(new BigDecimal("50000000")) >= 0 ? "REGULER_PLUS" : "REGULER";
            yield catatan;
        }
        default -> "PEMULA";
    };

    String bebasBiaya = levelKode == 3 ? "BEBAS_BIAYA_ADMIN" : "BIAYA_NORMAL";
    System.out.printf(localeId, "Saldo: Rp %,.2f | Tier: %s | Kebijakan: %s%n", saldo, tier, bebasBiaya);
}
