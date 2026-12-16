import java.util.Set;

public final class SelectiveRetryPolicy {
    private static final Set<Integer> TRANSIENT_CODES = Set.of(502, 503, 504);

    public static boolean shouldRetry(int httpStatus, boolean hasIdempotencyKey) {
        return hasIdempotencyKey && TRANSIENT_CODES.contains(httpStatus);
    }

    public static void main(String[] args) {
        assert shouldRetry(503, true);
        assert !shouldRetry(400, true) : "Client error 400 tidak boleh di-retry";
        assert !shouldRetry(503, false) : "Operasi tanpa Idempotency-Key tidak boleh di-retry otomatis";
        System.out.println("LULUS SelectiveRetryPolicy");
    }
}
