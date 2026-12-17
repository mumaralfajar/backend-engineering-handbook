package com.example.belajar;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReactiveAdvisoryService {

    public Map<String, Object> deliverWithBackpressure(List<String> items, int demandN) {
        if (demandN < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Demand tidak boleh negatif");
        }
        int take = Math.min(demandN, items.size());
        return Map.of(
                "delivered", items.subList(0, take),
                "bufferedRemaining", items.size() - take);
    }

    public void guardEventLoopBlocking(String threadName, boolean isBlockingOperation) {
        if (isBlockingOperation && threadName != null && threadName.startsWith("reactor-http-nio")) {
            throw new IllegalStateException("Operasi blocking dilarang di event-loop thread " + threadName);
        }
    }

    public String recommendStack(String workload) {
        return switch (workload) {
            case "streaming-backpressure", "high-concurrency-sse-proxy" -> "WEBFLUX_R2DBC";
            default -> "MVC_VIRTUAL_THREADS";
        };
    }

    public CompletableFuture<String> asyncWithFallback(boolean failUpstream) {
        CompletableFuture<String> future = failUpstream
                ? CompletableFuture.failedFuture(new RuntimeException("Upstream timeout"))
                : CompletableFuture.completedFuture("LIVE_BALANCE");
        return future.exceptionally(ex -> "CACHED_FALLBACK");
    }
}
