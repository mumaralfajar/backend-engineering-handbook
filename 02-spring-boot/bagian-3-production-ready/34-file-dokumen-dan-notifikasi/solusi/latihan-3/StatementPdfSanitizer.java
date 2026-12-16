import java.util.regex.Pattern;

public final class StatementPdfSanitizer {
    private static final Pattern RAW_NIK = Pattern.compile("\\b\\d{16}\\b");

    public static String sanitizeText(String raw) {
        return RAW_NIK.matcher(raw).replaceAll("[NIK-DISENSOR]");
    }

    public static void main(String[] args) {
        String out = sanitizeText("Nasabah Budi NIK 3171010101900001 Rekening 9010000017");
        assert !out.contains("3171010101900001") && out.contains("9010000017");
        System.out.println("LULUS StatementPdfSanitizer");
    }
}
