public class JacocoCoverageGate {
    static boolean passes(double domainLineCoveragePct) {
        return domainLineCoveragePct >= 80.0;
    }

    public static void main(String[] args) {
        assert passes(82.5);
        assert !passes(79.9);
        System.out.println("LULUS: JacocoCoverageGate");
    }
}
