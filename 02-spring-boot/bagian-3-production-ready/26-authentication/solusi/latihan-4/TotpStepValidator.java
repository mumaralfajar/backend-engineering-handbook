import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

public final class TotpStepValidator {
    private static final long STEP_SECONDS = 30L;

    public static String computeWindowOtp(String secret, long epochSec) throws Exception {
        long window = epochSec / STEP_SECONDS;
        byte[] payload = ByteBuffer.allocate(8).putLong(window).array();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload);
        int code = (ByteBuffer.wrap(digest).getInt(0) & 0x7fffffff) % 1_000_000;
        return String.format("%06d", code);
    }

    public static void main(String[] args) throws Exception {
        String secret = "KENARI-CABANG-901-MFA";
        String otp1 = computeWindowOtp(secret, 1_796_000_010L);
        String otp2 = computeWindowOtp(secret, 1_796_000_020L);
        String otpNext = computeWindowOtp(secret, 1_796_000_045L);
        assert otp1.length() == 6 && otp1.equals(otp2) : "Dalam jendela 30 detik yang sama OTP harus identik";
        assert !otp1.equals(otpNext) : "Jendela 30 detik berikutnya harus menghasilkan OTP berbeda";
        System.out.println("LULUS TotpStepValidator");
    }
}
