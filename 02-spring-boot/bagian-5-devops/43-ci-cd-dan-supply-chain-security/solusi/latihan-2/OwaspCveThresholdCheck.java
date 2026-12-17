public class OwaspCveThresholdCheck {
    static boolean shouldFailBuild(double cvssScore, boolean hasWaiver) {
        return cvssScore >= 7.0 && !hasWaiver;
    }

    public static void main(String[] args) {
        assert !shouldFailBuild(5.4, false);
        assert shouldFailBuild(7.5, false);
        assert !shouldFailBuild(7.5, true);
        System.out.println("LULUS: OwaspCveThresholdCheck");
    }
}
