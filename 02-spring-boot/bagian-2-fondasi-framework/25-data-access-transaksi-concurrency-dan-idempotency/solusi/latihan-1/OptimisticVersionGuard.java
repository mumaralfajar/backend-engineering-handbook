public final class OptimisticVersionGuard {
    public static long assertAndIncrement(long currentVersion, long expectedVersion) {
        if (currentVersion != expectedVersion) {
            throw new IllegalStateException("Optimistic lock conflict: versi usang.");
        }
        return currentVersion + 1;
    }
}
