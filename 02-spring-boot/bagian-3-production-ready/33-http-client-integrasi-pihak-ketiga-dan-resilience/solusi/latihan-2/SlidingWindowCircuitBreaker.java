import java.util.ArrayDeque;
import java.util.Deque;

public final class SlidingWindowCircuitBreaker {
    private final int windowSize;
    private final Deque<Boolean> window = new ArrayDeque<>();
    private boolean open = false;

    public SlidingWindowCircuitBreaker(int windowSize) {
        this.windowSize = windowSize;
    }

    public void record(boolean success) {
        window.addLast(success);
        if (window.size() > windowSize) {
            window.removeFirst();
        }
        if (window.size() == windowSize) {
            long fail = window.stream().filter(ok -> !ok).count();
            if (fail * 2 >= windowSize) {
                open = true;
            }
        }
    }

    public boolean isOpen() {
        return open;
    }

    public static void main(String[] args) {
        SlidingWindowCircuitBreaker cb = new SlidingWindowCircuitBreaker(4);
        cb.record(true);
        cb.record(false);
        cb.record(true);
        assert !cb.isOpen();
        cb.record(false);
        assert cb.isOpen() : "50% kegagalan pada jendela 4 panggilan harus membuka circuit";
        System.out.println("LULUS SlidingWindowCircuitBreaker");
    }
}
