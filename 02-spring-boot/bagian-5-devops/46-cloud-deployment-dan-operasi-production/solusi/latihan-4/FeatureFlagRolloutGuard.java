import java.util.Set;

public class FeatureFlagRolloutGuard {
    private static final Set<String> PILOT_BRANCHES = Set.of("901");

    static boolean isEnabledForBranch(String branchCode) {
        return PILOT_BRANCHES.contains(branchCode);
    }

    public static void main(String[] args) {
        assert isEnabledForBranch("901");
        assert !isEnabledForBranch("902");
        System.out.println("LULUS: FeatureFlagRolloutGuard");
    }
}
