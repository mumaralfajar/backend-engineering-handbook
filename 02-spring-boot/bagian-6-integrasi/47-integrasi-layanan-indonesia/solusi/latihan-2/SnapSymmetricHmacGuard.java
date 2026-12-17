import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class SnapSymmetricHmacGuard {
    static String sign(String method, String path, String token, String minifiedBody, String ts, String secret) throws Exception {
        String bodyHex = HexFormat.of()
                .formatHex(MessageDigest.getInstance("SHA-256").digest(minifiedBody.getBytes(StandardCharsets.UTF_8)))
                .toLowerCase();
        String str = method + ":" + path + ":" + token + ":" + bodyHex + ":" + ts;
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        return Base64.getEncoder().encodeToString(mac.doFinal(str.getBytes(StandardCharsets.UTF_8)));
    }

    public static void main(String[] args) throws Exception {
        String s1 = sign("POST", "/v1.0/transfer", "tok", "{\"amt\":10000}", "2026-12-17T01:00:00Z", "sec");
        String s2 = sign("POST", "/v1.0/transfer", "tok", "{\"amt\":10001}", "2026-12-17T01:00:00Z", "sec");
        assert MessageDigest.isEqual(s1.getBytes(StandardCharsets.UTF_8), s1.getBytes(StandardCharsets.UTF_8));
        assert !MessageDigest.isEqual(s1.getBytes(StandardCharsets.UTF_8), s2.getBytes(StandardCharsets.UTF_8));
        System.out.println("LULUS SnapSymmetricHmacGuard");
    }
}
