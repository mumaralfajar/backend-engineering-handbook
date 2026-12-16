import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

public final class NikBlindIndex {
    public static String compute(String hmacSecret, String nik) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(hmacSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(
                mac.doFinal(nik.getBytes(StandardCharsets.UTF_8))
        );
    }

    public static void main(String[] args) throws Exception {
        String idx1 = compute("kenari-index-key", "3171010101900001");
        String idx2 = compute("kenari-index-key", "3171010101900001");
        String idxOther = compute("kenari-index-key", "3171010101900002");
        assert idx1.equals(idx2) : "Blind index harus deterministik";
        assert !idx1.equals(idxOther) : "NIK berbeda harus menghasilkan index berbeda";
        System.out.println("LULUS NikBlindIndex");
    }
}
