import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

public final class PasswordHashVerifier {
    public static String hash(String plain) throws Exception {
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        byte[] derived = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(new PBEKeySpec(plain.toCharArray(), salt, 120_000, 256)).getEncoded();
        return Base64.getEncoder().encodeToString(salt) + "$" + Base64.getEncoder().encodeToString(derived);
    }

    public static boolean verify(String plain, String stored) throws Exception {
        String[] parts = stored.split("\\$");
        byte[] salt = Base64.getDecoder().decode(parts[0]);
        byte[] expected = Base64.getDecoder().decode(parts[1]);
        byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(new PBEKeySpec(plain.toCharArray(), salt, 120_000, 256)).getEncoded();
        return MessageDigest.isEqual(actual, expected);
    }

    public static void main(String[] args) throws Exception {
        String h1 = hash("Kenari2026!");
        String h2 = hash("Kenari2026!");
        assert !h1.equals(h2) : "Salt acak wajib menghasilkan hash berbeda";
        assert verify("Kenari2026!", h1);
        assert !verify("Salah", h1);
        System.out.println("LULUS PasswordHashVerifier");
    }
}
