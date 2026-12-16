public final class BranchScopeEvaluator {
    public static boolean canAccessBranchData(String actorRole, String actorBranch, String targetBranch) {
        if ("AUDITOR".equals(actorRole)) {
            return true;
        }
        return actorBranch != null && actorBranch.equals(targetBranch);
    }

    public static void main(String[] args) {
        assert canAccessBranchData("SUPERVISOR", "901", "901") : "Cabang sama harus diizinkan";
        assert !canAccessBranchData("SUPERVISOR", "902", "901") : "Lintas cabang wajib ditolak";
        assert canAccessBranchData("AUDITOR", "HQ", "901") : "AUDITOR lintas cabang diizinkan";
        System.out.println("LULUS BranchScopeEvaluator");
    }
}
