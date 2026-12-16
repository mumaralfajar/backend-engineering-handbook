import java.nio.charset.StandardCharsets;

public final class MagicByteValidator {
    public static boolean isPdf(byte[] data) {
        return data != null && data.length >= 5
                && data[0] == '%' && data[1] == 'P' && data[2] == 'D' && data[3] == 'F' && data[4] == '-';
    }

    public static boolean isPng(byte[] data) {
        return data != null && data.length >= 4
                && (data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G';
    }

    public static void main(String[] args) {
        assert isPdf("%PDF-1.4\n".getBytes(StandardCharsets.UTF_8));
        assert !isPdf("<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8));
        assert isPng(new byte[]{(byte) 0x89, 'P', 'N', 'G'});
        System.out.println("LULUS MagicByteValidator");
    }
}
