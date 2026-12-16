public final class AccountLockOrder {
    public static String[] order(String a, String b) {
        return a.compareTo(b) <= 0 ? new String[] { a, b } : new String[] { b, a };
    }
}
