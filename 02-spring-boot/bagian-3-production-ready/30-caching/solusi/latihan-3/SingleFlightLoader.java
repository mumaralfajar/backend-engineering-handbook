import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

public final class SingleFlightLoader {
    private final ConcurrentHashMap<String, CompletableFuture<String>> inFlight = new ConcurrentHashMap<>();

    public String getOrLoad(String key, Supplier<String> loader) {
        CompletableFuture<String> fresh = new CompletableFuture<>();
        CompletableFuture<String> existing = inFlight.putIfAbsent(key, fresh);
        if (existing != null) {
            return existing.join();
        }
        try {
            String value = loader.get();
            fresh.complete(value);
            return value;
        } finally {
            inFlight.remove(key, fresh);
        }
    }

    public static void main(String[] args) throws InterruptedException {
        SingleFlightLoader sf = new SingleFlightLoader();
        AtomicInteger calls = new AtomicInteger();
        Supplier<String> slowLoader = () -> {
            calls.incrementAndGet();
            try { Thread.sleep(80); } catch (InterruptedException ignored) {}
            return "TAB-KENARI-V1";
        };
        int workers = 6;
        CountDownLatch ready = new CountDownLatch(workers);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(workers);
        try {
            CompletableFuture<?>[] tasks = new CompletableFuture[workers];
            for (int i = 0; i < workers; i++) {
                tasks[i] = CompletableFuture.runAsync(() -> {
                    ready.countDown();
                    try { start.await(); } catch (InterruptedException ignored) {}
                    sf.getOrLoad("TAB-KENARI", slowLoader);
                }, pool);
            }
            ready.await();
            start.countDown();
            CompletableFuture.allOf(tasks).join();
        } finally {
            pool.shutdown();
        }
        assert calls.get() == 1 : "Loader seharusnya hanya dipanggil 1 kali, aktual=" + calls.get();
        System.out.println("LULUS SingleFlightLoader");
    }
}
