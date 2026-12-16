import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

public class VirtualThreadBatchRunner {
    public static void main(String[] args) throws Exception {
        AtomicInteger completed = new AtomicInteger(0);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = IntStream.range(0, 200)
                    .mapToObj(i -> executor.submit(() -> {
                        assert Thread.currentThread().isVirtual();
                        completed.incrementAndGet();
                    }))
                    .toList();
            for (var f : futures) {
                f.get();
            }
        }
        assert completed.get() == 200;
        System.out.println("LULUS: VirtualThreadBatchRunner");
    }
}
