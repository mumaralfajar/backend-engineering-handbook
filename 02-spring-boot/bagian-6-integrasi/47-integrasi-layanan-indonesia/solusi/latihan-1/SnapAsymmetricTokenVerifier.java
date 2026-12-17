import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

public class SnapAsymmetricTokenVerifier {
    static boolean verify(String clientKey, Instant timestamp, String sigB64, PublicKey pk, Instant serverNow) throws Exception {
        if (Math.abs(Duration.between(timestamp, serverNow).getSeconds()) > 300) {
            return false;
        }
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initVerify(pk);
        sig.update((clientKey + "|" + timestamp).getBytes(StandardCharsets.UTF_8));
        return sig.verify(Base64.getDecoder().decode(sigB64));
    }

    public static void main(String[] args) throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair kp = kpg.generateKeyPair();

        Instant now = Instant.parse("2026-12-17T01:00:00Z");
        Signature rsa = Signature.getInstance("SHA256withRSA");
        rsa.initSign(kp.getPrivate());
        rsa.update(("partner-1|" + now).getBytes(StandardCharsets.UTF_8));
        String sig = Base64.getEncoder().encodeToString(rsa.sign());

        assert verify("partner-1", now, sig, kp.getPublic(), now.plusSeconds(60));
        assert !verify("partner-1", now, sig, kp.getPublic(), now.plusSeconds(400));
        System.out.println("LULUS SnapAsymmetricTokenVerifier");
    }
}
