import java.nio.charset.StandardCharsets;

public class QrisEmvcoCrc16Generator {
    static String crc16(String input) {
        int crc = 0xFFFF;
        for (byte b : input.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                crc = (crc & 0x8000) != 0 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
            }
        }
        return String.format("%04X", crc);
    }

    static String tlv(String tag, String val) {
        return tag + String.format("%02d", val.length()) + val;
    }

    public static void main(String[] args) {
        String body = tlv("00", "01") + tlv("01", "12") + tlv("54", "25000") + tlv("59", "KOPI CONTOH") + "6304";
        String full = body + crc16(body);
        assert full.contains("010212");
        assert full.contains("540525000");
        assert crc16(full.substring(0, full.length() - 4)).equals(full.substring(full.length() - 4));
        System.out.println("LULUS QrisEmvcoCrc16Generator");
    }
}
