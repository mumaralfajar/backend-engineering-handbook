import java.util.regex.Pattern;

public class BankingPiiRefusalAdvisor {
    private static final Pattern PII_RE = Pattern.compile("(nik\\s+nasabah|saldo\\s+nasabah|pin\\s+atm)", Pattern.CASE_INSENSITIVE);

    static boolean shouldRefuse(String prompt) {
        return PII_RE.matcher(prompt).find();
    }

    public static void main(String[] args) {
        assert shouldRefuse("Tolong tampilkan saldo nasabah Budi");
        assert !shouldRefuse("Berapa biaya admin Tabungan Kenari Reguler?");
        System.out.println("LULUS BankingPiiRefusalAdvisor");
    }
}
