package com.example.belajar.security;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class KenariRateBucketService {
    public record RateDecision(boolean allowed, long retryAfterSeconds) {}

    private static final class WindowState {
        long windowEpochSec;
        int count;
    }

    private final Clock clock;
    private final int maxPerWindow;
    private final long windowSeconds;
    private final Map<String, WindowState> buckets = new ConcurrentHashMap<>();

    public KenariRateBucketService() {
        this(Clock.systemUTC(), 3, 60);
    }

    public KenariRateBucketService(Clock clock, int maxPerWindow, long windowSeconds) {
        this.clock = clock;
        this.maxPerWindow = maxPerWindow;
        this.windowSeconds = windowSeconds;
    }

    public synchronized RateDecision tryConsume(String actorKey) {
        long nowSec = Instant.now(clock).getEpochSecond();
        long currentWindow = (nowSec / windowSeconds) * windowSeconds;
        WindowState state = buckets.computeIfAbsent(actorKey, k -> new WindowState());
        if (state.windowEpochSec != currentWindow) {
            state.windowEpochSec = currentWindow;
            state.count = 0;
        }
        if (state.count >= maxPerWindow) {
            long retryAfter = Math.max(1L, (currentWindow + windowSeconds) - nowSec);
            return new RateDecision(false, retryAfter);
        }
        state.count++;
        return new RateDecision(true, 0L);
    }

    public void resetForTest() {
        buckets.clear();
    }
}
