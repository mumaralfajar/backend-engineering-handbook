public final class BiFastStateMachine {
    public static String nextOnInquiry(int attempt, String externalStatus) {
        if ("SUCCESS".equals(externalStatus) || "FAILED".equals(externalStatus)) {
            return externalStatus;
        }
        return attempt >= 30 ? "INVESTIGATION" : "UNKNOWN";
    }

    public static void main(String[] args) {
        assert "UNKNOWN".equals(nextOnInquiry(5, "TIMEOUT"));
        assert "INVESTIGATION".equals(nextOnInquiry(30, "TIMEOUT")) : "Inquiry ke-30 tanpa kepastian harus INVESTIGATION";
        assert "FAILED".equals(nextOnInquiry(2, "FAILED"));
        System.out.println("LULUS BiFastStateMachine");
    }
}
