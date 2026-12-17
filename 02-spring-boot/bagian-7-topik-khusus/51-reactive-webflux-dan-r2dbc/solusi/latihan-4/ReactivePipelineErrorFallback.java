import java.util.concurrent.CompletableFuture;

public class ReactivePipelineErrorFallback {
    public static void main(String[] args) {
        String result = CompletableFuture.<String>failedFuture(new RuntimeException("503"))
                .exceptionally(ex -> "FALLBACK_RATE")
                .join();
        assert "FALLBACK_RATE".equals(result);
        System.out.println("LULUS ReactivePipelineErrorFallback");
    }
}
