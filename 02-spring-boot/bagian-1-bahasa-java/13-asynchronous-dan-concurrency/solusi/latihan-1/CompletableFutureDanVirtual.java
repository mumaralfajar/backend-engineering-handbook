// File: solusi/latihan-1/CompletableFutureDanVirtual.java
import java.math.BigDecimal;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;

public class CompletableFutureDanVirtual {
    public static void main(String[] args) {
        try (var vtExec = Executors.newVirtualThreadPerTaskExecutor()) {
            var a = CompletableFuture.supplyAsync(() -> {
                if (!Thread.currentThread().isVirtual()) throw new IllegalStateException("Bukan VT");
                return new BigDecimal("120000.00");
            }, vtExec);
            var b = CompletableFuture.supplyAsync(() -> new BigDecimal("80000.00"), vtExec);
            BigDecimal sum = a.thenCombine(b, BigDecimal::add).join();
            System.out.println("CF_VIRTUAL_SUM=" + sum.toPlainString());
        }
    }
}
