public class OpenShiftUidGuard {
    static boolean supportsArbitraryUid(boolean runAsNonRoot, boolean rootGroupWritable, int randomUid) {
        return runAsNonRoot && rootGroupWritable && randomUid > 0;
    }

    public static void main(String[] args) {
        assert supportsArbitraryUid(true, true, 1000720000);
        assert !supportsArbitraryUid(false, true, 0);
        System.out.println("LULUS: OpenShiftUidGuard");
    }
}
