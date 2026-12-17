public class PanPinLogMasker {
    static String sanitizeLog(String pan, String pinBlock) {
        String maskedPan = pan.substring(0, 6) + "*".repeat(pan.length() - 10) + pan.substring(pan.length() - 4);
        String redactedPin = pinBlock == null ? "NONE" : "[REDACTED]";
        return "DE2=" + maskedPan + ",DE52=" + redactedPin;
    }

    public static void main(String[] args) {
        String line = sanitizeLog("6274120000009999", "A1B2C3D4E5F60708");
        assert line.contains("627412******9999");
        assert !line.contains("A1B2C3D4E5F60708");
        System.out.println("LULUS PanPinLogMasker");
    }
}
