public class BankingLogMasker {
    static String maskNik(String logPayload) {
        return logPayload.replaceAll("\\b(\\d{12})(\\d{4})\\b", "************$2");
    }

    public static void main(String[] args) {
        String masked = maskNik("CIF created nik=3171000000000001");
        assert !masked.contains("3171000000000001");
        assert masked.endsWith("************0001");
        System.out.println("LULUS: BankingLogMasker");
    }
}
