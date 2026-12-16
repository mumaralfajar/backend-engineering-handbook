import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

public final class WebhookHmacVerifier {
    public static String sign(String secret, String body) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
    }

    public static boolean verify(String secret, String body, String signatureHex) throws Exception {
        String expected = sign(secret, body);
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signatureHex.getBytes(StandardCharsets.UTF_8));
    }

    public static void main(String[] args) throws Exception {
        String sig = sign("kenari-wh-secret", "{\"id\":\"tx-1\"}");
        assert verify("kenari-wh-secret", "{\"id\":\"tx-1\"}", sig);
        assert !verify("kenari-wh-secret", "{\"id\":\"tx-2\"}", sig);
        System.out.println("LULUS WebhookHmacVerifier");
    }
}
