public class AllOpenProxyValidator {
    static boolean isProxySafe(boolean hasTransactional, boolean isFinal, boolean hasAllOpenPlugin) {
        return !hasTransactional || !isFinal || hasAllOpenPlugin;
    }

    public static void main(String[] args) {
        assert !isProxySafe(true, true, false);
        assert isProxySafe(true, true, true);
        System.out.println("LULUS AllOpenProxyValidator");
    }
}
