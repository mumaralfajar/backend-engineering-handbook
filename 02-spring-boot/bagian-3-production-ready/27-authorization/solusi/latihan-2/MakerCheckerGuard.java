public final class MakerCheckerGuard {
    public record Decision(boolean pendingApproval, boolean holdPlaced) {}

    public static Decision evaluateSubmission(String txType, long amount) {
        if ("DEPOSIT".equals(txType)) {
            return new Decision(amount > 100_000_000L, false);
        }
        if ("TRANSFER_DEBIT".equals(txType)) {
            boolean pending = amount > 25_000_000L;
            return new Decision(pending, pending);
        }
        throw new IllegalArgumentException("Tipe transaksi tidak dikenal: " + txType);
    }

    public static void assertCanApprove(String makerSub, String checkerSub) {
        if (makerSub == null || checkerSub == null || makerSub.equals(checkerSub)) {
            throw new SecurityException("Checker tidak boleh sama dengan maker");
        }
    }

    public static void main(String[] args) {
        Decision dep = evaluateSubmission("DEPOSIT", 150_000_000L);
        assert dep.pendingApproval() && !dep.holdPlaced() : "Setoran kredit tidak boleh memasang hold";
        Decision trf = evaluateSubmission("TRANSFER_DEBIT", 30_000_000L);
        assert trf.pendingApproval() && trf.holdPlaced() : "Transfer debit besar harus memasang hold";
        boolean rejected = false;
        try {
            assertCanApprove("spv-901-a", "spv-901-a");
        } catch (SecurityException expected) {
            rejected = true;
        }
        assert rejected : "Self-approval wajib ditolak";
        System.out.println("LULUS MakerCheckerGuard");
    }
}
