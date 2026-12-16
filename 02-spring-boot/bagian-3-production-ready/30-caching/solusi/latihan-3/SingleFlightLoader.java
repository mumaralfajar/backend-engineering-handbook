import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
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

    public static void main(String[] args) {
        SingleFlightLoader sf = new SingleFlightLoader();
        AtomicInteger calls = new AtomicInteger();
        Supplier<String> slowLoader = () -> {
            calls.incrementAndGet();
            try { Thread.sleep(30); } catch (InterruptedException ignored) {}
            return "TAB-KENARI-V1";
        };
        CompletableFuture<?>[] tasks = new CompletableFuture[6];
        for (int i = 0; i < tasks.length; i++) {
            tasks[i] = CompletableFuture.runAsync(() -> sf.getOrLoad("TAB-KENARI", slowLoader));
        }
        CompletableFuture.allOf(tasks).join();
        assert calls.get() == 1 : "Loader seharusnya hanya dipanggil 1 kali, aktual=" + calls.get();
        System.out.println("LULUS SingleFlightLoader");
    }
}
