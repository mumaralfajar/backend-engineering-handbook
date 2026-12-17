public class SemVerReleaseGuard {
    static boolean isValidTag(String tag) {
        return tag != null && tag.matches("v\\d+\\.\\d+\\.\\d+");
    }

    public static void main(String[] args) {
        assert isValidTag("v2.3.0");
        assert !isValidTag("release-2.3");
        System.out.println("LULUS: SemVerReleaseGuard");
    }
}
